import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import type { AiSkillInput } from '~/core/types/ai.types';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiSkillInputError,
  updateAiSkill,
} from '~/server/infrastructure/ai/mastra';

/** Changes a skill, or turns it on or off. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<AiSkillInput>(event);
  try {
    const skill = await updateAiSkill(
      getRouterParam(event, 'id', { decode: true }) ?? '',
      body ?? {}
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
