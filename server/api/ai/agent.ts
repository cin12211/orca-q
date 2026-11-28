import { handleChatStream } from '@mastra/ai-sdk';
import { createUIMessageStreamResponse, type UIMessage } from 'ai';
import { createError, defineEventHandler, readBody } from 'h3';
import {
  AgentToolName,
  type DbAgentRequestBody,
} from '~/components/modules/agent/types';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { AiAgentKind } from '~/core/types/ai.types';
import type { DatabaseAdapter } from '~/server/infrastructure/agent/core/types';
import { buildAgentSystemPrompt } from '~/server/infrastructure/agent/systemPromt';
import {
  createDbAgentTools,
  resolveActiveTools,
} from '~/server/infrastructure/agent/tools';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { runCliAgentChat } from '~/server/infrastructure/ai/cli-agents';
import {
  DB_AGENT_ID,
  createRunContext,
  getMastra,
  requiresDbToolApproval,
} from '~/server/infrastructure/ai/mastra';
import {
  AiProviderConfigError,
  createProviderModel,
  describeProviderError,
} from '~/server/infrastructure/ai/providers';
import { getDatabaseSource } from '~/server/infrastructure/driver/db-connection';

/** Model steps per user turn before the agent must answer. */
const MAX_AGENT_STEPS = 8;

function resolveDialect(
  body: DbAgentRequestBody
): DbAgentRequestBody['dialect'] {
  if (body.dialect) {
    return body.dialect;
  }

  switch (body.dbType) {
    case DatabaseClientType.MYSQL:
    case DatabaseClientType.MYSQL2:
    case DatabaseClientType.MARIADB:
      return 'mysql';
    case DatabaseClientType.ORACLE:
      return 'oracle';
    case DatabaseClientType.SQLITE3:
    case DatabaseClientType.BETTER_SQLITE3:
      return 'sqlite';
    default:
      return 'postgresql';
  }
}

function resolveDatabaseClientType(
  body: DbAgentRequestBody
): DatabaseClientType {
  switch (body.dbType) {
    case DatabaseClientType.MYSQL:
    case DatabaseClientType.MYSQL2:
      return DatabaseClientType.MYSQL;
    case DatabaseClientType.MARIADB:
      return DatabaseClientType.MARIADB;
    case DatabaseClientType.ORACLE:
      return DatabaseClientType.ORACLE;
    case DatabaseClientType.SQLITE3:
    case DatabaseClientType.BETTER_SQLITE3:
      return DatabaseClientType.SQLITE3;
    default:
      return DatabaseClientType.POSTGRES;
  }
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

  const hasDbConnection = Boolean(
    body.dbConnectionString ||
      body.host ||
      body.filePath ||
      (body.providerKind && body.managedSqlite)
  );

  try {
    const adapter: DatabaseAdapter | null = hasDbConnection
      ? await getDatabaseSource({
          ...body,
          type: resolveDatabaseClientType(body),
        })
      : null;

    if (body.selection?.kind === AiAgentKind.Cli) {
      return await runCliAgentChat(event, body);
    }

    const dialect = resolveDialect(body);
    const schemaSnapshots = resolveSchemaSnapshots(body);
    const model = createProviderModel(
      body.provider as NonNullable<DbAgentRequestBody['provider']>,
      body.selection?.modelId ?? ''
    );

    const allTools = createDbAgentTools({
      model,
      adapter,
      dialect,
      schemaSnapshots,
    });
    const activeTools = new Set<string>(
      resolveActiveTools(adapter, schemaSnapshots)
    );
    const tools = Object.fromEntries(
      Object.entries(allTools).filter(([name]) => activeTools.has(name))
    );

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
        requestContext: createRunContext({
          model,
          tools,
          instructions: buildAgentSystemPrompt(schemaSnapshots),
        }),
        maxSteps: MAX_AGENT_STEPS,
        requireToolApproval: requiresDbToolApproval,
        // A clarifying question ends the turn so the user can answer it.
        stopWhen: ({
          steps,
        }: {
          steps: Array<{ toolCalls?: Array<{ toolName: string }> }>;
        }) =>
          steps.some(step =>
            step.toolCalls?.some(
              call => call.toolName === AgentToolName.AskClarification
            )
          ),
      },
    });

    return createUIMessageStreamResponse({ stream });
  } catch (error: unknown) {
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
