import { defineEventHandler } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { clearAiTraces } from '~/server/infrastructure/ai/mastra';

/** Deletes every agent trace. Chat history is kept. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);
  await clearAiTraces();
  return { ok: true };
});
