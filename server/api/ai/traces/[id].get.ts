import { createError, defineEventHandler, getRouterParam } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { getAiTraceDetail } from '~/server/infrastructure/ai/mastra';

/** Every step of one agent run. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const traceId = getRouterParam(event, 'id');
  if (!traceId) {
    throw createError({ statusCode: 400, message: 'trace id is required' });
  }

  const detail = await getAiTraceDetail(traceId);
  if (!detail) {
    throw createError({ statusCode: 404, message: 'Trace not found' });
  }
  return detail;
});
