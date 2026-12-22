import { handleChatStream } from '@mastra/ai-sdk';
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  type UIMessage,
} from 'ai';
import { createError, defineEventHandler, readBody } from 'h3';
import {
  AgentChatToolName,
  type DbAgentRequestBody,
} from '~/components/modules/agent/types';
import { chatSkillNames } from '~/core/helpers/chat-attachments';
import { AiAgentKind } from '~/core/types/ai.types';
import { buildAgentSystemPrompt } from '~/server/infrastructure/agent/systemPromt';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { runCliAgentChat } from '~/server/infrastructure/ai/cli-agents';
import {
  DB_AGENT_ID,
  buildFamilySystemPrompt,
  createFamilyMcpTools,
  createMemoryTools,
  createSkillEditTools,
  loadAgentMemory,
  loadAgentSkills,
  withAttachedSkills,
  withAgentMemory,
  createRunContext,
  getMastra,
  requiresDbToolApproval,
  resolveThreadProject,
  stripUnsupportedChunkFields,
  withProjectInstructions,
  resolveRequestFamily,
  resolveSqlClientType,
  resolveSqlDialect,
  type DbAgentRun,
} from '~/server/infrastructure/ai/mastra';
import {
  AiProviderConfigError,
  buildReasoningProviderOptions,
  createProviderModel,
  describeProviderError,
} from '~/server/infrastructure/ai/providers';
import { createQueryFileBridge } from '~/server/infrastructure/ai/query-file-actions';
import { withOpenQueryFile } from '~/server/infrastructure/ai/query-file-prompt';

/** Model steps per user turn before the agent must answer. */
const MAX_AGENT_STEPS = 8;

/** Text of the newest message, where "/" skills ride. */
function latestMessageText(body: DbAgentRequestBody): string {
  const message = (body.messages ?? []).at(-1) as UIMessage | undefined;
  return (message?.parts ?? [])
    .map(part => (part.type === 'text' ? part.text : ''))
    .join('\n');
}

function resolveSchemaSnapshots(
  body: DbAgentRequestBody
): DbAgentRequestBody['schemaSnapshots'] {
  if (body.schemaSnapshots?.length) {
    return body.schemaSnapshots;
  }

  if (body.schemaSnapshot) {
    return [body.schemaSnapshot];
  }

  return undefined;
}

export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<DbAgentRequestBody>(event);

  if (!body?.threadId || !body.resourceId) {
    throw createError({
      statusCode: 400,
      message: 'threadId and resourceId are required',
    });
  }

  const family = resolveRequestFamily(body);
  let closeTools = null as (() => Promise<void>) | null;

  try {
    if (body.selection?.kind === AiAgentKind.Cli) {
      return await runCliAgentChat(event, body);
    }

    const { project, isNewThread } = await resolveThreadProject(
      body.threadId,
      body.resourceId,
      body.projectId
    );

    const [memoryContext, skills] = await Promise.all([
      loadAgentMemory(body.resourceId, project),
      loadAgentSkills(chatSkillNames(latestMessageText(body))),
    ]);

    const model = createProviderModel(
      body.provider as NonNullable<DbAgentRequestBody['provider']>,
      body.selection?.modelId ?? ''
    );

    const buildRun = async (
      queryFiles: ReturnType<typeof createQueryFileBridge>
    ): Promise<DbAgentRun> => {
      if (family !== 'sql' && body.connection) {
        // Redis, MongoDB, RabbitMQ, Kafka: OrcaQ's read-only MCP tools.
        const familyTools = await createFamilyMcpTools(
          body.connection,
          family,
          { timeZone: body.timeZone, queryFiles }
        );
        closeTools = familyTools.close;
        return {
          model,
          tools: familyTools.tools,
          instructions: buildFamilySystemPrompt(body.connection, family),
        };
      }

      const dialect = resolveSqlDialect(body);
      // SQL: the same MCP tools a local agent CLI gets.
      const sqlTools = body.connection
        ? await createFamilyMcpTools(body.connection, 'sql', {
            timeZone: body.timeZone,
            queryFiles,
          })
        : null;
      closeTools = sqlTools?.close ?? null;
      return {
        model,
        tools: sqlTools?.tools ?? {},
        instructions: buildAgentSystemPrompt(
          resolveSchemaSnapshots(body),
          dialect
        ),
      };
    };

    // The file tools stream their actions into this response, so the chat
    // stream is merged into one the server can also write to.
    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
        const queryFiles = createQueryFileBridge(writer, {
          workspaceId: body.resourceId,
          connectionName: body.connection?.name ?? '',
        });
        const built = await buildRun(queryFiles);
        const run: DbAgentRun = {
          ...built,
          tools: {
            ...built.tools,
            ...createMemoryTools(body.resourceId, project),
            ...createSkillEditTools(),
          },
          skills: skills.available,
        };
        const instructions = withAttachedSkills(
          withAgentMemory(
            withProjectInstructions(
              withOpenQueryFile(run.instructions, body),
              project
            ),
            memoryContext
          ),
          skills.attached
        );

        const chatStream = await handleChatStream({
          mastra: getMastra(),
          agentId: DB_AGENT_ID,
          version: 'v6',
          sendReasoning: body.sendReasoning ?? true,
          sendSources: true,
          params: {
            // Memory holds the history: only the newest message is needed.
            messages: (body.messages ?? []).slice(-1) as UIMessage[],
            memory: {
              thread: {
                id: body.threadId,
                metadata: {
                  connectionId: body.connectionId,
                  connectionName: body.connectionName,
                  // Metadata is merged: set the project only on creation so
                  // a stale client never moves the thread back.
                  ...(isNewThread && project ? { projectId: project.id } : {}),
                },
              },
              resource: body.resourceId,
            },
            requestContext: createRunContext({ ...run, instructions }),
            maxSteps: MAX_AGENT_STEPS,
            providerOptions: buildReasoningProviderOptions(
              body.provider as NonNullable<DbAgentRequestBody['provider']>,
              body.reasoningEffort
            ) as never,
            requireToolApproval: requiresDbToolApproval,
            // A clarifying question ends the turn so the user can answer it.
            stopWhen: ({
              steps,
            }: {
              steps: Array<{ toolCalls?: Array<{ toolName: string }> }>;
            }) =>
              steps.some(step =>
                step.toolCalls?.some(
                  call => call.toolName === AgentChatToolName.AskClarification
                )
              ),
          },
        });

        writer.merge(
          chatStream.pipeThrough(stripUnsupportedChunkFields()).pipeThrough(
            new TransformStream({
              flush: async () => {
                queryFiles.cancelAll();
                await closeTools?.().catch(() => {});
              },
            })
          )
        );
      },
      onError: error => describeProviderError(error),
    });

    return createUIMessageStreamResponse({ stream });
  } catch (error: unknown) {
    await closeTools?.().catch(() => {});
    if (error instanceof AiProviderConfigError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    console.error('DB Agent API Error:', error);
    throw createError({
      statusCode: 500,
      message: describeProviderError(error),
    });
  }
});
