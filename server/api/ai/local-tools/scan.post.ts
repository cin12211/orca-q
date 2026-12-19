import { defineEventHandler } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { scanLocalTools } from '~/server/infrastructure/ai/local-tools';

/** Runs only when the user asks (onboarding or Settings > AI). */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);
  return scanLocalTools();
});
