import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { answerPendingApproval } from '~/server/infrastructure/ai/cli-agents';

/** The user's answer to a data change a local agent CLI wants to run. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const { approved } = await readBody<{ approved?: boolean }>(event);
  const answered = answerPendingApproval(
    getRouterParam(event, 'id') ?? '',
    approved === true
  );

  if (!answered) {
    throw createError({
      statusCode: 404,
      message: 'This confirmation expired or was already answered.',
    });
  }
  return { ok: true };
});
