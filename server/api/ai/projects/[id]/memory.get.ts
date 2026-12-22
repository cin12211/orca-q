import { createError, defineEventHandler, getRouterParam } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { getAiProject, readAiMemory } from '~/server/infrastructure/ai/mastra';

/** The memory the agent keeps for one project. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const project = await getAiProject(getRouterParam(event, 'id') ?? '');
  if (!project) {
    throw createError({ statusCode: 404, message: 'Project not found' });
  }
  return readAiMemory('project', project.id);
});
