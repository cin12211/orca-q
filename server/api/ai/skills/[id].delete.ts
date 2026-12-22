import { createError, defineEventHandler, getRouterParam } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiSkillInputError,
  deleteAiSkill,
} from '~/server/infrastructure/ai/mastra';

/** Deletes one of the user's skills. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  try {
    const deleted = await deleteAiSkill(
      getRouterParam(event, 'id', { decode: true }) ?? ''
    );
    if (!deleted) {
      throw createError({ statusCode: 404, message: 'Skill not found' });
    }
    return { deleted: true };
  } catch (error) {
    if (error instanceof AiSkillInputError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    throw error;
  }
});
