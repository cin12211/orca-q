import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import type { AgentQueryFileActionAnswer } from '~/components/modules/agent/types';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { answerQueryFileAction } from '~/server/infrastructure/ai/query-file-actions';

/** The chat's result for a query file action the agent asked for. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<Partial<AgentQueryFileActionAnswer>>(event);
  const answer: AgentQueryFileActionAnswer =
    body?.ok === true
      ? { ok: true, result: (body as { result?: unknown }).result ?? null }
      : {
          ok: false,
          error:
            typeof (body as { error?: unknown })?.error === 'string'
              ? (body as { error: string }).error
              : 'The action failed.',
        };

  if (!answerQueryFileAction(getRouterParam(event, 'id') ?? '', answer)) {
    throw createError({
      statusCode: 404,
      message: 'This action expired or was already answered.',
    });
  }
  return { ok: true };
});
