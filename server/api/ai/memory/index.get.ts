import { createError, defineEventHandler, getQuery } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { readAiMemory } from '~/server/infrastructure/ai/mastra';

/** The memory the agent keeps for one workspace. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const { resourceId } = getQuery(event);
  if (typeof resourceId !== 'string' || !resourceId) {
    throw createError({ statusCode: 400, message: 'resourceId is required' });
  }
  return readAiMemory('workspace', resourceId);
});
