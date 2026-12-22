import { createError, defineEventHandler, readBody } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiMemoryInputError,
  writeAiMemory,
} from '~/server/infrastructure/ai/mastra';

/** Replaces a workspace's memory (an empty text clears it). */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<{ resourceId?: string; content?: unknown }>(
    event
  );
  if (typeof body?.resourceId !== 'string' || !body.resourceId) {
    throw createError({ statusCode: 400, message: 'resourceId is required' });
  }
  try {
    return await writeAiMemory('workspace', body.resourceId, body.content);
  } catch (error) {
    if (error instanceof AiMemoryInputError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    throw error;
  }
});
