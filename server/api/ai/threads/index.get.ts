import { createError, defineEventHandler, getQuery } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { listAiThreads } from '~/server/infrastructure/ai/mastra';

/** Chat threads of one workspace, newest first. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const { resourceId } = getQuery(event);
  if (typeof resourceId !== 'string' || !resourceId) {
    throw createError({ statusCode: 400, message: 'resourceId is required' });
  }

  return listAiThreads(resourceId);
});
