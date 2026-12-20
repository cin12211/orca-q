import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { claudeEffortArg } from '~/server/infrastructure/ai/providers/reasoning-options';
import { parseJsonLine, readLines } from './line-reader';
import {
  ORCAQ_MCP_SERVER_NAME,
  stripMcpPrefix,
  type CliEventSink,
  type CliTurnHandle,
  type CliTurnInput,
} from './types';

type Json = Record<string, any>;

export function buildClaudeArgs(input: CliTurnInput, mcpConfigPath: string) {
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--input-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    // No built-in tools (shell, files, web): only OrcaQ's MCP tools.
    '--tools',
    '',
    '--strict-mcp-config',
    '--setting-sources',
    'project',
    '--mcp-config',
    mcpConfigPath,
    '--allowedTools',
    `mcp__${ORCAQ_MCP_SERVER_NAME}`,
    '--append-system-prompt',
    input.systemPrompt,
  ];
  if (input.modelId && input.modelId !== 'default') {
    args.push('--model', input.modelId);
  }
  const effort = claudeEffortArg(input.effort);
  if (effort) args.push('--effort', effort);
  if (input.sessionId) args.push('--resume', input.sessionId);
  return args;
}

/**
 * Maps Claude Code stream-json frames to CLI events. Text and thinking come
 * from partial `stream_event` deltas; tool calls and results come from the
 * complete `assistant` / `user` frames.
 */
export function createClaudeEventMapper(emit: CliEventSink) {
  let messageId = 'm0';

  return (frame: Json) => {
    switch (frame.type) {
      case 'system':
        if (frame.subtype === 'init' && typeof frame.session_id === 'string') {
          emit({ type: 'session', sessionId: frame.session_id });
        }
        if (frame.subtype === 'init' && typeof frame.model === 'string') {
          emit({ type: 'model', model: frame.model });
        }
        return;
      case 'stream_event': {
        const event = frame.event ?? {};
        if (event.type === 'message_start') {
          messageId = event.message?.id ?? `m${Date.now()}`;
        }
        if (event.type === 'content_block_delta') {
          const id = `${messageId}-${event.index ?? 0}`;
          if (event.delta?.type === 'text_delta') {
            emit({ type: 'text-delta', id, delta: event.delta.text ?? '' });
          } else if (event.delta?.type === 'thinking_delta') {
            emit({
              type: 'reasoning-delta',
              id,
              delta: event.delta.thinking ?? '',
            });
          }
        }
        return;
      }
      case 'assistant':
        for (const block of frame.message?.content ?? []) {
          if (block.type === 'tool_use') {
            emit({
              type: 'tool-start',
              toolCallId: block.id,
              toolName: stripMcpPrefix(block.name ?? 'tool'),
              input: block.input ?? {},
            });
          }
        }
        return;
      case 'user':
        for (const block of frame.message?.content ?? []) {
          if (block.type === 'tool_result') {
            emit({
              type: 'tool-end',
              toolCallId: block.tool_use_id,
              output: normalizeToolResult(block.content),
              isError: Boolean(block.is_error),
            });
          }
        }
        return;
      case 'result':
        if (typeof frame.session_id === 'string') {
          emit({ type: 'session', sessionId: frame.session_id });
        }
        if (frame.is_error) {
          emit({
            type: 'error',
            message:
              typeof frame.result === 'string' && frame.result
                ? frame.result
                : `Claude Code stopped: ${frame.subtype ?? 'error'}`,
          });
        }
        return;
    }
  };
}

/** MCP results are `[{ type: 'text', text: '<json>' }]`: parse when possible. */
export function normalizeToolResult(content: unknown): unknown {
  const blocks = Array.isArray(content) ? content : [content];
  const text = blocks
    .map(block =>
      typeof block === 'string'
        ? block
        : block && typeof block === 'object' && 'text' in block
          ? String((block as { text: unknown }).text)
          : ''
    )
    .join('');

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function startClaudeTurn(
  input: CliTurnInput,
  emit: CliEventSink
): CliTurnHandle {
  // The MCP config holds the bearer token: a 0600 file, never argv.
  const configDir = mkdtempSync(path.join(tmpdir(), 'orcaq-claude-'));
  const mcpConfigPath = path.join(configDir, 'mcp.json');
  writeFileSync(
    mcpConfigPath,
    JSON.stringify({
      mcpServers: {
        [ORCAQ_MCP_SERVER_NAME]: {
          type: 'http',
          url: input.mcpUrl,
          headers: { Authorization: `Bearer ${input.mcpToken}` },
        },
      },
    }),
    { mode: 0o600 }
  );

  const child = spawn(input.binaryPath, buildClaudeArgs(input, mcpConfigPath), {
    cwd: input.cwd,
    env: input.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const map = createClaudeEventMapper(emit);
  let stderr = '';
  readLines(child.stdout, line => {
    const frame = parseJsonLine(line);
    if (frame) map(frame);
  });
  child.stderr.on('data', chunk => {
    stderr = (stderr + String(chunk)).slice(-4000);
  });

  child.stdin.end(
    `${JSON.stringify({
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'text', text: input.prompt }],
      },
    })}\n`
  );

  const done = new Promise<void>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => {
      rmSync(configDir, { recursive: true, force: true });
      if (code === 0 || code === null) resolve();
      else
        reject(new Error(stderr.trim() || `Claude Code exited with ${code}`));
    });
  });

  return { done, kill: () => child.kill('SIGTERM') };
}
