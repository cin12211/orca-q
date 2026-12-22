import { createError, defineEventHandler, getRouterParam } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiSkillInputError,
  resetAiSkill,
} from '~/server/infrastructure/ai/mastra';

/** Puts an OrcaQ skill back to its original text. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  try {
    const skill = await resetAiSkill(
      getRouterParam(event, 'id', { decode: true }) ?? ''
    );
    if (!skill) {
      throw createError({ statusCode: 404, message: 'Skill not found' });
    }
    return skill;
  } catch (error) {
    if (error instanceof AiSkillInputError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    throw error;
  }
});
