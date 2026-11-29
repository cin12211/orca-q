import { spawn } from 'node:child_process';
import { codexEffortValue } from '~/server/infrastructure/ai/providers/reasoning-options';
import { parseJsonLine, readLines } from './line-reader';
import {
  ORCAQ_MCP_SERVER_NAME,
  type CliEventSink,
  type CliTurnHandle,
  type CliTurnInput,
} from './types';

type Json = Record<string, any>;

/** Env var Codex reads the MCP bearer token from (never argv). */
export const CODEX_MCP_TOKEN_ENV = 'ORCAQ_MCP_TOKEN';

export function buildCodexArgs(input: CliTurnInput): string[] {
  const prefix = `mcp_servers.${ORCAQ_MCP_SERVER_NAME}`;
  const args = [
    'exec',
    '--json',
    '--skip-git-repo-check',
    // Codex's own shell and file tools stay read-only; DB changes go through
    // OrcaQ's MCP, which asks the user.
    '--sandbox',
    'read-only',
    '-c',
    `${prefix}.url=${JSON.stringify(input.mcpUrl)}`,
    '-c',
    `${prefix}.bearer_token_env_var=${JSON.stringify(CODEX_MCP_TOKEN_ENV)}`,
    '-c',
    `${prefix}.default_tools_approval_mode="approve"`,
  ];
  if (input.modelId && input.modelId !== 'default') {
    args.push('--model', input.modelId);
  }
  const effort = codexEffortValue(input.effort);
  if (effort)
    args.push('-c', `model_reasoning_effort=${JSON.stringify(effort)}`);
  if (input.sessionId) args.push('resume', input.sessionId);
  // Prompt from stdin.
  args.push('-');
  return args;
}

/** Maps `codex exec --json` events to CLI events. */
export function createCodexEventMapper(emit: CliEventSink) {
  return (event: Json) => {
    switch (event.type) {
      case 'thread.started':
        if (typeof event.thread_id === 'string') {
          emit({ type: 'session', sessionId: event.thread_id });
        }
        return;
      case 'item.started':
      case 'item.updated':
      case 'item.completed': {
        const item = event.item ?? {};
        const completed = event.type === 'item.completed';

        if (item.type === 'agent_message' && completed && item.text) {
          emit({ type: 'text-delta', id: item.id, delta: item.text });
        } else if (item.type === 'reasoning' && completed && item.text) {
          emit({ type: 'reasoning-delta', id: item.id, delta: item.text });
        } else if (item.type === 'mcp_tool_call') {
          if (event.type === 'item.started') {
            emit({
              type: 'tool-start',
              toolCallId: item.id,
              toolName: item.tool ?? 'tool',
              input: item.arguments ?? {},
            });
          } else if (completed) {
            emit({
              type: 'tool-end',
              toolCallId: item.id,
              output: item.error ?? normalizeCodexResult(item.result),
              isError: item.status === 'failed' || Boolean(item.error),
            });
          }
        } else if (item.type === 'command_execution') {
          if (event.type === 'item.started') {
            emit({
              type: 'tool-start',
              toolCallId: item.id,
              toolName: 'shell',
              input: { command: item.command },
            });
          } else if (completed) {
            emit({
              type: 'tool-end',
              toolCallId: item.id,
              output: item.aggregated_output ?? '',
              isError: item.exit_code !== 0,
            });
          }
        }
        // `error` items are config warnings Codex prints at start: skipped.
        return;
      }
      case 'turn.failed':
        emit({
          type: 'error',
          message: event.error?.message ?? 'Codex could not finish the turn.',
        });
        return;
      case 'error':
        emit({ type: 'error', message: event.message ?? 'Codex failed.' });
        return;
    }
  };
}

function normalizeCodexResult(result: unknown): unknown {
  const content = (result as { content?: unknown })?.content;
  if (!Array.isArray(content)) return result ?? null;

  const text = content
    .map(block =>
      block && typeof block === 'object' && 'text' in block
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

export function startCodexTurn(
  input: CliTurnInput,
  emit: CliEventSink
): CliTurnHandle {
  const child = spawn(input.binaryPath, buildCodexArgs(input), {
    cwd: input.cwd,
    env: { ...input.env, [CODEX_MCP_TOKEN_ENV]: input.mcpToken },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const map = createCodexEventMapper(emit);
  let stderr = '';
  readLines(child.stdout, line => {
    const event = parseJsonLine(line);
    if (event) map(event);
  });
  child.stderr.on('data', chunk => {
    stderr = (stderr + String(chunk)).slice(-4000);
  });

  // Codex has no system prompt flag for exec: the first turn carries it.
  const prompt = input.sessionId
    ? input.prompt
    : `${input.systemPrompt}\n\n---\n\n${input.prompt}`;
  child.stdin.end(prompt);

  const done = new Promise<void>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0 || code === null) resolve();
      else {
        const lastError = stderr
          .split('\n')
          .filter(line => /error/i.test(line) && !/rmcp::transport/.test(line))
          .pop();
        reject(new Error(lastError?.trim() || `Codex exited with ${code}`));
      }
    });
  });

  return { done, kill: () => child.kill('SIGTERM') };
}
