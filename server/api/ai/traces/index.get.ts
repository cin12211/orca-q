import { defineEventHandler, getQuery } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { listAiTraces } from '~/server/infrastructure/ai/mastra';

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined;

/** Agent runs recorded by Mastra observability, newest first. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const query = getQuery(event);
  return listAiTraces({
    resourceId: text(query.resourceId),
    threadId: text(query.threadId),
    errorsOnly: query.errorsOnly === 'true' || query.errorsOnly === '1',
    page: Number(query.page ?? 0) || 0,
    perPage: Number(query.perPage ?? 25) || 25,
  });
});
