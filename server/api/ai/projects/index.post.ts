import { createError, defineEventHandler, readBody } from 'h3';
import type { AiProjectInput } from '~/core/types/ai.types';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiProjectInputError,
  createAiProject,
} from '~/server/infrastructure/ai/mastra';

/** Creates a chat project in a workspace. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<AiProjectInput & { resourceId?: string }>(event);
  try {
    return await createAiProject(body?.resourceId ?? '', body ?? {});
  } catch (error) {
    if (error instanceof AiProjectInputError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    throw error;
  }
});
