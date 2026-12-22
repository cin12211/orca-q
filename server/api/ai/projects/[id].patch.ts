import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import type { AiProjectInput } from '~/core/types/ai.types';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiProjectInputError,
  updateAiProject,
} from '~/server/infrastructure/ai/mastra';

/** Changes a project's name, icon, instructions or chat defaults. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<AiProjectInput>(event);
  try {
    const project = await updateAiProject(
      getRouterParam(event, 'id') ?? '',
      body ?? {}
    );
    if (!project) {
      throw createError({ statusCode: 404, message: 'Project not found' });
    }
    return project;
  } catch (error) {
    if (error instanceof AiProjectInputError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    throw error;
  }
});
