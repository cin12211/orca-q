import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  AiMemoryInputError,
  getAiProject,
  writeAiMemory,
} from '~/server/infrastructure/ai/mastra';

/** Replaces a project's memory (an empty text clears it). */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const project = await getAiProject(getRouterParam(event, 'id') ?? '');
  if (!project) {
    throw createError({ statusCode: 404, message: 'Project not found' });
  }
  const body = await readBody<{ content?: unknown }>(event);
  try {
    return await writeAiMemory('project', project.id, body?.content);
  } catch (error) {
    if (error instanceof AiMemoryInputError) {
      throw createError({ statusCode: 400, message: error.message });
    }
    throw error;
  }
});
