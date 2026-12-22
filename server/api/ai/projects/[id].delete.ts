import { createError, defineEventHandler, getRouterParam } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { deleteAiProject } from '~/server/infrastructure/ai/mastra';

/** Deletes a project; its threads move back to the workspace history. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const deleted = await deleteAiProject(getRouterParam(event, 'id') ?? '');
  if (!deleted) {
    throw createError({ statusCode: 404, message: 'Project not found' });
  }
  return { ok: true };
});
