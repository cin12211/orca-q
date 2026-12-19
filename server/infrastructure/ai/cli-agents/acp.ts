import { spawn } from 'node:child_process';
import { readAcpSessionModels } from '~/server/infrastructure/ai/local-tools/model-catalog';
import { parseJsonLine, readLines } from './line-reader';
import {
  ORCAQ_MCP_SERVER_NAME,
  stripMcpPrefix,
  type CliEventSink,
  type CliTurnHandle,
  type CliTurnInput,
} from './types';

type Json = Record<string, any>;

const ACP_PROTOCOL_VERSION = 1;
const REQUEST_TIMEOUT_MS = 120_000;

/** Maps ACP `session/update` notifications to CLI events. */
export function createAcpUpdateMapper(emit: CliEventSink) {
  let textBlock = 0;
  let reasoningBlock = 0;
  let lastKind: 'text' | 'reasoning' | 'tool' = 'text';

  return (update: Json) => {
    switch (update.sessionUpdate) {
      case 'agent_message_chunk': {
        if (lastKind !== 'text') textBlock += 1;
        lastKind = 'text';
        const text = update.content?.type === 'text' ? update.content.text : '';
        if (text)
          emit({ type: 'text-delta', id: `t${textBlock}`, delta: text });
        return;
      }
      case 'agent_thought_chunk': {
        if (lastKind !== 'reasoning') reasoningBlock += 1;
        lastKind = 'reasoning';
        const text = update.content?.type === 'text' ? update.content.text : '';
        if (text) {
          emit({
            type: 'reasoning-delta',
            id: `r${reasoningBlock}`,
            delta: text,
          });
        }
        return;
      }
      case 'tool_call':
        lastKind = 'tool';
        emit({
          type: 'tool-start',
          toolCallId: update.toolCallId,
          toolName: stripMcpPrefix(update.title ?? update.kind ?? 'tool'),
          input: update.rawInput ?? {},
        });
        if (update.status === 'completed' || update.status === 'failed') {
          emit({
            type: 'tool-end',
            toolCallId: update.toolCallId,
            output: update.rawOutput ?? contentText(update.content),
            isError: update.status === 'failed',
          });
        }
        return;
      case 'tool_call_update':
        if (update.status === 'completed' || update.status === 'failed') {
          emit({
            type: 'tool-end',
            toolCallId: update.toolCallId,
            output: update.rawOutput ?? contentText(update.content),
            isError: update.status === 'failed',
          });
        }
        return;
    }
  };
}

function contentText(content: unknown): unknown {
  if (!Array.isArray(content)) return content ?? null;
  const text = content
    .map(item => item?.content?.text ?? item?.text ?? '')
    .join('');
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Picks the option that allows this one call. OrcaQ's MCP gates writes itself. */
export function pickAllowOption(options: Json[] | undefined): string | null {
  const list = options ?? [];
  const allow =
    list.find(option => option.kind === 'allow_once') ??
    list.find(option => option.kind === 'allow_always');
  return allow?.optionId ?? null;
}

export function startAcpTurn(
  input: CliTurnInput,
  emit: CliEventSink
): CliTurnHandle {
  const args = [...(input.acpArgs ?? [])];
  const pickedModel =
    input.modelId && input.modelId !== 'default' ? input.modelId : undefined;
  if (pickedModel && input.acpModelFlag) {
    args.push(input.acpModelFlag, pickedModel);
  }

  const child = spawn(input.binaryPath, args, {
    cwd: input.cwd,
    env: input.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let nextId = 1;
  const pending = new Map<
    number,
    { resolve: (value: Json) => void; reject: (error: Error) => void }
  >();
  const mapUpdate = createAcpUpdateMapper(emit);
  let stderr = '';

  const send = (message: Json) => {
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  };

  const request = (method: string, params: Json): Promise<Json> => {
    const id = nextId++;
    send({ id, method, params });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, REQUEST_TIMEOUT_MS);
      pending.set(id, {
        resolve: value => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: error => {
          clearTimeout(timer);
          reject(error);
        },
      });
    });
  };

  readLines(child.stdout, line => {
    const message = parseJsonLine(line);
    if (!message) return;

    // Response to one of our requests.
    if ('id' in message && !('method' in message)) {
      const entry = pending.get(message.id as number);
      if (!entry) return;
      pending.delete(message.id as number);
      if (message.error) {
        entry.reject(
          new Error((message.error as Json).message ?? 'ACP request failed')
        );
      } else {
        entry.resolve((message.result as Json) ?? {});
      }
      return;
    }

    const method = message.method as string;
    const params = (message.params as Json) ?? {};

    if (method === 'session/update') {
      mapUpdate(params.update ?? {});
      return;
    }

    // Requests from the agent.
    if ('id' in message) {
      if (method === 'session/request_permission') {
        const optionId = pickAllowOption(params.options);
        send({
          id: message.id,
          result: {
            outcome: optionId
              ? { outcome: 'selected', optionId }
              : { outcome: 'cancelled' },
          },
        });
        return;
      }
      // No file system or terminal access is offered.
      send({
        id: message.id,
        error: { code: -32601, message: `${method} is not supported by OrcaQ` },
      });
    }
  });

  child.stderr.on('data', chunk => {
    stderr = (stderr + String(chunk)).slice(-4000);
  });

  const run = async () => {
    const init = await request('initialize', {
      protocolVersion: ACP_PROTOCOL_VERSION,
      clientCapabilities: {
        fs: { readTextFile: false, writeTextFile: false },
        terminal: false,
      },
    });

    const capabilities = (init.agentCapabilities as Json) ?? {};
    if (capabilities.mcpCapabilities?.http === false) {
      throw new Error(
        'This agent cannot connect to MCP servers over HTTP, so it cannot reach OrcaQ.'
      );
    }

    const mcpServers = [
      {
        type: 'http',
        name: ORCAQ_MCP_SERVER_NAME,
        url: input.mcpUrl,
        headers: [{ name: 'Authorization', value: `Bearer ${input.mcpToken}` }],
      },
    ];

    let sessionId: string | undefined;
    let sessionResult: Json = {};
    let resumed = false;
    if (input.sessionId && capabilities.loadSession) {
      try {
        sessionResult = await request('session/load', {
          sessionId: input.sessionId,
          cwd: input.cwd,
          mcpServers,
        });
        sessionId = input.sessionId;
        resumed = true;
      } catch {
        // Session gone: start a new one below.
      }
    }
    if (!sessionId) {
      sessionResult = await request('session/new', {
        cwd: input.cwd,
        mcpServers,
      });
      sessionId = String(sessionResult.sessionId);
    }
    emit({ type: 'session', sessionId });

    // Pick the model on the session when the command line could not.
    const session = readAcpSessionModels(sessionResult);
    let model = session?.current;
    if (
      session &&
      pickedModel &&
      !input.acpModelFlag &&
      pickedModel !== session.current &&
      session.models.some(item => item.id === pickedModel)
    ) {
      await (session.via === 'config'
        ? request('session/set_config_option', {
            sessionId,
            configId: session.configId,
            value: pickedModel,
          })
        : request('session/set_model', { sessionId, modelId: pickedModel }));
      model = pickedModel;
    }
    if (model) emit({ type: 'model', model });

    const text = resumed
      ? input.prompt
      : `${input.systemPrompt}\n\n---\n\n${input.prompt}`;
    const result = await request('session/prompt', {
      sessionId,
      prompt: [{ type: 'text', text }],
    });

    if (result.stopReason === 'refusal') {
      emit({ type: 'error', message: 'The agent refused this request.' });
    }
  };

  const done = new Promise<void>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => {
      for (const entry of pending.values()) {
        entry.reject(new Error(stderr.trim() || `Agent exited with ${code}`));
      }
      pending.clear();
    });

    run()
      .then(() => {
        child.stdin.end();
        child.kill('SIGTERM');
        resolve();
      })
      .catch(error => {
        child.kill('SIGTERM');
        reject(
          error instanceof Error && stderr.trim()
            ? new Error(`${error.message}\n${stderr.trim().slice(-500)}`)
            : error
        );
      });
  });

  return { done, kill: () => child.kill('SIGTERM') };
}
