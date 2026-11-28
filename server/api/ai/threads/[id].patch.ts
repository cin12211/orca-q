import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { renameAiThread } from '~/server/infrastructure/ai/mastra';

/** Renames a thread; the generated title will not replace it afterwards. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const { title } = await readBody<{ title?: string }>(event);
  if (typeof title !== 'string' || !title.trim()) {
    throw createError({ statusCode: 400, message: 'title is required' });
  }

  const thread = await renameAiThread(
    getRouterParam(event, 'id') ?? '',
    title.trim().slice(0, 200)
  );
  if (!thread) {
    throw createError({ statusCode: 404, message: 'Thread not found' });
  }
  return thread;
});
