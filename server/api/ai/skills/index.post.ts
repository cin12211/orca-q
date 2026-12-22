import { createError, defineEventHandler, readBody } from 'h3';
import type { AiSkillInput } from '~/core/types/ai.types';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiSkillInputError,
  createAiSkill,
} from '~/server/infrastructure/ai/mastra';

/** Creates a skill. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<AiSkillInput>(event);
  try {
    return await createAiSkill(body ?? {});
  } catch (error) {
    if (error instanceof AiSkillInputError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    throw error;
  }
});
