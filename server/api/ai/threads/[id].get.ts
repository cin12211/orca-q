import { createError, defineEventHandler, getRouterParam } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { getAiThread } from '~/server/infrastructure/ai/mastra';

/** One thread with its messages as AI SDK v6 UI messages. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const thread = await getAiThread(getRouterParam(event, 'id') ?? '');
  if (!thread) {
    throw createError({ statusCode: 404, message: 'Thread not found' });
  }
  return thread;
});
