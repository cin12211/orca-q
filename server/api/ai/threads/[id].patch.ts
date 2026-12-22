import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  getAiMemory,
  getAiProject,
  renameAiThread,
  setAiThreadProject,
  type AiThreadSummary,
} from '~/server/infrastructure/ai/mastra';

/**
 * Renames a thread (the generated title will not replace it afterwards)
 * and/or moves it into a project of its workspace (`projectId: null` moves
 * it back to the history).
 */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const threadId = getRouterParam(event, 'id') ?? '';
  const body = await readBody<{ title?: string; projectId?: string | null }>(
    event
  );
  const hasTitle = body?.title !== undefined;
  const hasProject = body?.projectId !== undefined;

  if (!hasTitle && !hasProject) {
    throw createError({
      statusCode: 400,
      message: 'title or projectId is required',
    });
  }
  if (hasTitle && (typeof body.title !== 'string' || !body.title.trim())) {
    throw createError({ statusCode: 400, message: 'title is required' });
  }

  const stored = await getAiMemory().getThreadById({ threadId });
  if (!stored) {
    throw createError({ statusCode: 404, message: 'Thread not found' });
  }

  let thread: AiThreadSummary | null = null;

  if (hasProject) {
    const projectId = body.projectId || null;
    if (projectId) {
      const project = await getAiProject(projectId);
      if (!project || project.workspaceId !== stored.resourceId) {
        throw createError({ statusCode: 404, message: 'Project not found' });
      }
    }
    thread = await setAiThreadProject(threadId, projectId);
  }

  if (hasTitle) {
    thread = await renameAiThread(
      threadId,
      (body.title as string).trim().slice(0, 200)
    );
  }

  if (!thread) {
    throw createError({ statusCode: 404, message: 'Thread not found' });
  }
  return thread;
});
