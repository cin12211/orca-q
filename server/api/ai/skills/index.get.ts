import { defineEventHandler } from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { listAiSkills } from '~/server/infrastructure/ai/mastra';

/** Agent skills, shared by every workspace. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);
  return listAiSkills();
});
