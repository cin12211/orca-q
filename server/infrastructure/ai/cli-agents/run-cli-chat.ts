import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  type UIMessageStreamWriter,
} from 'ai';
import { createError, getRequestURL, type H3Event } from 'h3';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DbAgentRequestBody } from '~/components/modules/agent/types';
import { withoutChatAttachments } from '~/core/helpers/chat-attachments';
import { AiLocalToolId } from '~/core/types/ai.types';
import {
  CliProtocol,
  findCliBinary,
  getLocalToolDefinition,
  probeEnv,
} from '~/server/infrastructure/ai/local-tools';
import {
  getAiMemory,
  renameAiThread,
  resolveThreadProject,
  setAiThreadMetadata,
} from '~/server/infrastructure/ai/mastra';
import { issueMcpChatGrant } from '~/server/infrastructure/mcp';
import { saveAgentExport } from '../exports';
import { createQueryFileBridge } from '../query-file-actions';
import { startAcpTurn } from './acp';
import { createPendingApproval } from './approvals';
import { startClaudeTurn } from './claude-code';
import { startCodexTurn } from './codex';
import { buildCliAgentSystemPrompt } from './system-prompt';
import { generateCliThreadTitle } from './thread-title';
import type {
  CliAgentEvent,
  CliEventSink,
  CliTurnHandle,
  CliTurnInput,
} from './types';

type StoredPart = Record<string, unknown>;

/** A small, fast model for titles where the CLI takes an alias. */
const TITLE_MODELS: Partial<Record<AiLocalToolId, string>> = {
  [AiLocalToolId.ClaudeCode]: 'haiku',
};

const DRIVERS: Partial<
  Record<
    CliProtocol,
    (input: CliTurnInput, emit: CliEventSink) => CliTurnHandle
  >
> = {
  [CliProtocol.ClaudeStreamJson]: startClaudeTurn,
  [CliProtocol.CodexExec]: startCodexTurn,
  [CliProtocol.Acp]: startAcpTurn,
};

function lastUserText(body: DbAgentRequestBody): { id: string; text: string } {
  const message = [...(body.messages ?? [])]
    .reverse()
    .find(item => item.role === 'user');
  const text = (message?.parts ?? [])
    .map(part => (part.type === 'text' ? part.text : ''))
    .join('\n')
    .trim();
  return { id: message?.id ?? randomUUID(), text };
}

/** The user's own words: the `[Tool hints]` block the composer adds is not. */
const withoutToolHints = (text: string) =>
  text.replace(/^\[Tool hints\][\s\S]*?\n\n/, '');

/** For the thread title: the person's words, not attached files. */
const titleText = (text: string) =>
  withoutChatAttachments(withoutToolHints(text));

/** The chat's thread, and whether this turn created it. */
async function ensureThread(body: DbAgentRequestBody, title: string) {
  const memory = getAiMemory();
  const existing = await memory.getThreadById({ threadId: body.threadId });
  if (existing) return { thread: existing, created: false };

  const { project } = await resolveThreadProject(
    body.threadId,
    body.resourceId,
    body.projectId
  );

  const now = new Date();
  const thread = await memory.saveThread({
    thread: {
      id: body.threadId,
      resourceId: body.resourceId,
      title: title.slice(0, 60),
      createdAt: now,
      updatedAt: now,
      metadata: {
        connectionId: body.connectionId,
        connectionName: body.connectionName,
        // Grouping only: CLI chats do not get the project's instructions yet.
        ...(project ? { projectId: project.id } : {}),
      },
    },
  });
  return { thread, created: true };
}

async function saveTurn(
  body: DbAgentRequestBody,
  user: { id: string; text: string },
  assistantId: string,
  parts: StoredPart[],
  metadata?: Record<string, unknown>
) {
  const now = Date.now();
  const base = { threadId: body.threadId, resourceId: body.resourceId };
  await getAiMemory().saveMessages({
    messages: [
      {
        ...base,
        id: user.id,
        role: 'user',
        createdAt: new Date(now),
        content: { format: 2, parts: [{ type: 'text', text: user.text }] },
      },
      ...(parts.length
        ? [
            {
              ...base,
              id: assistantId,
              role: 'assistant' as const,
              createdAt: new Date(now + 1),
              content: {
                format: 2 as const,
                parts: parts as never,
                ...(metadata ? { metadata } : {}),
              },
            },
          ]
        : []),
    ],
  });
}

/**
 * Bridges driver events to an AI SDK UI message stream and collects the
 * parts stored in chat memory.
 */
export function createCliStreamBridge(writer: UIMessageStreamWriter) {
  const open = new Map<string, 'text' | 'reasoning'>();
  const parts: StoredPart[] = [];
  const texts = new Map<string, StoredPart>();
  const tools = new Map<string, StoredPart>();

  const closeBlocks = () => {
    for (const [id, kind] of open) {
      writer.write({
        type: kind === 'text' ? 'text-end' : 'reasoning-end',
        id,
      });
    }
    open.clear();
  };

  const handle = (event: CliAgentEvent) => {
    switch (event.type) {
      case 'text-delta':
      case 'reasoning-delta': {
        const kind = event.type === 'text-delta' ? 'text' : 'reasoning';
        const id = `${kind}-${event.id}`;
        if (!open.has(id)) {
          closeBlocks();
          open.set(id, kind);
          writer.write({
            type: kind === 'text' ? 'text-start' : 'reasoning-start',
            id,
          });
        }
        writer.write({
          type: kind === 'text' ? 'text-delta' : 'reasoning-delta',
          id,
          delta: event.delta,
        });

        let stored = texts.get(id);
        if (!stored) {
          stored =
            kind === 'text'
              ? { type: 'text', text: '' }
              : { type: 'reasoning', reasoning: '', details: [] };
          texts.set(id, stored);
          parts.push(stored);
        }
        if (kind === 'text') stored.text = `${stored.text}${event.delta}`;
        else stored.reasoning = `${stored.reasoning}${event.delta}`;
        return;
      }
      case 'tool-start': {
        closeBlocks();
        if (tools.has(event.toolCallId)) return;
        writer.write({
          type: 'tool-input-available',
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          input: event.input,
          dynamic: true,
        });
        const stored: StoredPart = {
          type: 'tool-invocation',
          toolInvocation: {
            state: 'call',
            toolCallId: event.toolCallId,
            toolName: event.toolName,
            args: event.input,
          },
        };
        tools.set(event.toolCallId, stored);
        parts.push(stored);
        return;
      }
      case 'tool-end': {
        if (event.isError) {
          writer.write({
            type: 'tool-output-error',
            toolCallId: event.toolCallId,
            errorText:
              typeof event.output === 'string'
                ? event.output
                : JSON.stringify(event.output),
            dynamic: true,
          });
        } else {
          writer.write({
            type: 'tool-output-available',
            toolCallId: event.toolCallId,
            output: event.output,
            dynamic: true,
          });
        }
        const stored = tools.get(event.toolCallId);
        if (stored) {
          stored.toolInvocation = {
            ...(stored.toolInvocation as object),
            state: 'result',
            result: event.output,
          };
        }
        return;
      }
      case 'error':
        closeBlocks();
        writer.write({ type: 'error', errorText: event.message });
        return;
      case 'session':
        return;
      case 'model':
        // Written by the runner, which knows the agent and the picked alias.
        return;
    }
  };

  return { handle, closeBlocks, parts };
}

export async function runCliAgentChat(
  event: H3Event,
  body: DbAgentRequestBody
): Promise<Response> {
  const toolId = body.selection.providerId as AiLocalToolId;
  const definition = getLocalToolDefinition(toolId);
  const driver = definition && DRIVERS[definition.protocol];

  if (!definition || !driver) {
    throw createError({
      statusCode: 400,
      message: `${definition?.label ?? toolId} cannot run OrcaQ chats yet.`,
    });
  }

  const binaryPath = definition.binaries
    .map(name => findCliBinary(name))
    .find(Boolean);
  if (!binaryPath) {
    throw createError({
      statusCode: 400,
      message: `${definition.label} was not found on this machine. Scan again in Settings > AI.`,
    });
  }

  if (!body.connection) {
    throw createError({
      statusCode: 400,
      message: 'Open a database connection to chat with a local agent.',
    });
  }

  const connection = body.connection;
  const user = lastUserText(body);
  if (!user.text) {
    throw createError({ statusCode: 400, message: 'The message is empty.' });
  }

  const { thread, created } = await ensureThread(body, titleText(user.text));
  const metadata = (thread.metadata ?? {}) as Record<string, unknown>;
  // A session belongs to one CLI: switching agents mid-thread starts fresh.
  const sessionId =
    metadata.cliAgentId === toolId && typeof metadata.cliSessionId === 'string'
      ? metadata.cliSessionId
      : undefined;

  const origin = getRequestURL(event).origin;
  const assistantId = randomUUID();

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: 'start', messageId: assistantId });
      const startedAt = Date.now();

      const pendingApprovals = new Set<() => void>();
      const queryFiles = createQueryFileBridge(writer, {
        workspaceId: body.resourceId,
        connectionName: connection.name,
      });
      const grant = issueMcpChatGrant({
        connection,
        chat: {
          timeZone: body.timeZone,
          saveExport: saveAgentExport,
          queryFiles,
        },
        approveWrite: async ({ sql }) => {
          const approval = createPendingApproval();
          pendingApprovals.add(approval.cancel);
          writer.write({
            type: 'data-cli-approval',
            id: approval.id,
            data: { state: 'pending', sql, connectionName: connection.name },
          });
          const approved = await approval.result;
          pendingApprovals.delete(approval.cancel);
          writer.write({
            type: 'data-cli-approval',
            id: approval.id,
            data: {
              state: approved ? 'approved' : 'declined',
              sql,
              connectionName: connection.name,
            },
          });
          return approved;
        },
      });

      const cwd = mkdtempSync(path.join(tmpdir(), 'orcaq-agent-'));
      const bridge = createCliStreamBridge(writer);
      let newSessionId = sessionId;
      let cliModel: string | undefined;

      // A new thread gets an LLM title, asked in parallel with the answer.
      const titleGrant = created
        ? issueMcpChatGrant({ connection, approveWrite: async () => false })
        : undefined;
      const titleJob = titleGrant
        ? generateCliThreadTitle(
            driver,
            {
              binaryPath,
              modelId:
                TITLE_MODELS[toolId] ?? (body.selection.modelId || 'default'),
              mcpUrl: `${origin}/mcp`,
              mcpToken: titleGrant.token,
              env: probeEnv(),
              acpArgs: definition.acpArgs,
              acpModelFlag: definition.acpModelFlag,
            },
            titleText(user.text)
          ).finally(() => titleGrant.revoke())
        : Promise.resolve(null);

      const handle = driver(
        {
          binaryPath,
          prompt: user.text,
          systemPrompt: buildCliAgentSystemPrompt(
            connection,
            body.openQueryFile
          ),
          modelId: body.selection.modelId || 'default',
          effort: body.reasoningEffort,
          sessionId,
          mcpUrl: `${origin}/mcp`,
          mcpToken: grant.token,
          cwd,
          env: probeEnv(),
          acpArgs: definition.acpArgs,
          acpModelFlag: definition.acpModelFlag,
        },
        cliEvent => {
          if (cliEvent.type === 'session') newSessionId = cliEvent.sessionId;
          if (cliEvent.type === 'model' && cliEvent.model !== cliModel) {
            cliModel = cliEvent.model;
            writer.write({
              type: 'message-metadata',
              messageMetadata: {
                cliModel,
                cliAgentId: toolId,
                cliModelId: body.selection.modelId || 'default',
              },
            });
          }
          bridge.handle(cliEvent);
        }
      );

      // Stop the CLI when the user presses Stop or closes the chat.
      const onClose = () => handle.kill();
      event.node.req.on('close', onClose);

      try {
        await handle.done;
      } catch (error) {
        bridge.handle({
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        event.node.req.off('close', onClose);
        for (const cancel of pendingApprovals) cancel();
        queryFiles.cancelAll();
        grant.revoke();
        rmSync(cwd, { recursive: true, force: true });
        bridge.closeBlocks();
      }

      const durationMs = Date.now() - startedAt;
      const cliMetadata = {
        ...(cliModel
          ? {
              cliModel,
              cliAgentId: toolId,
              cliModelId: body.selection.modelId || 'default',
            }
          : {}),
        durationMs,
      };
      writer.write({ type: 'message-metadata', messageMetadata: cliMetadata });

      await saveTurn(body, user, assistantId, bridge.parts, cliMetadata);
      // Rename before `finish`, so the client's refresh sees the new title.
      const title = await titleJob;
      if (title) await renameAiThread(body.threadId, title).catch(() => {});
      writer.write({ type: 'finish' });
      await setAiThreadMetadata(body.threadId, {
        cliAgentId: toolId,
        cliSessionId: newSessionId,
        agentLabel: definition.label,
      });
    },
    onError: error => (error instanceof Error ? error.message : String(error)),
  });

  return createUIMessageStreamResponse({ stream });
}
