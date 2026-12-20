import { defineEventHandler, getRouterParam } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { deleteAiThread } from '~/server/infrastructure/ai/mastra';

export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  await deleteAiThread(getRouterParam(event, 'id') ?? '');
  return { ok: true };
});
