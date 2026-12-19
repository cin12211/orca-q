import { handleChatStream } from '@mastra/ai-sdk';
import { createUIMessageStreamResponse, type UIMessage } from 'ai';
import { createError, defineEventHandler, readBody } from 'h3';
import {
  AgentChatToolName,
  type DbAgentRequestBody,
} from '~/components/modules/agent/types';
import { AiAgentKind } from '~/core/types/ai.types';
import { buildAgentSystemPrompt } from '~/server/infrastructure/agent/systemPromt';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { runCliAgentChat } from '~/server/infrastructure/ai/cli-agents';
import {
  DB_AGENT_ID,
  buildFamilySystemPrompt,
  createFamilyMcpTools,
  createRunContext,
  getMastra,
  requiresDbToolApproval,
  stripUnsupportedChunkFields,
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

/** Model steps per user turn before the agent must answer. */
const MAX_AGENT_STEPS = 8;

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
  let closeTools: (() => Promise<void>) | null = null;

  try {
    if (body.selection?.kind === AiAgentKind.Cli) {
      return await runCliAgentChat(event, body);
    }

    const model = createProviderModel(
      body.provider as NonNullable<DbAgentRequestBody['provider']>,
      body.selection?.modelId ?? ''
    );

    let run: DbAgentRun;

    if (family !== 'sql' && body.connection) {
      // Redis, MongoDB, RabbitMQ, Kafka: OrcaQ's read-only MCP tools.
      const familyTools = await createFamilyMcpTools(body.connection, family, {
        timeZone: body.timeZone,
      });
      closeTools = familyTools.close;
      run = {
        model,
        tools: familyTools.tools,
        instructions: buildFamilySystemPrompt(body.connection, family),
      };
    } else {
      const dialect = resolveSqlDialect(body);
      // SQL: the same MCP tools a local agent CLI gets.
      const sqlTools = body.connection
        ? await createFamilyMcpTools(body.connection, 'sql', {
            timeZone: body.timeZone,
          })
        : null;
      closeTools = sqlTools?.close ?? null;
      run = {
        model,
        tools: sqlTools?.tools ?? {},
        instructions: buildAgentSystemPrompt(
          resolveSchemaSnapshots(body),
          dialect
        ),
      };
    }

    const stream = await handleChatStream({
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
            },
          },
          resource: body.resourceId,
        },
        requestContext: createRunContext(run),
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

    const close = closeTools;
    const compatible = stream.pipeThrough(stripUnsupportedChunkFields());
    return createUIMessageStreamResponse({
      stream: close
        ? compatible.pipeThrough(
            new TransformStream({ flush: () => close().catch(() => {}) })
          )
        : compatible,
    });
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
