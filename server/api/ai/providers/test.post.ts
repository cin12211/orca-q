import { defineEventHandler, readBody } from 'h3';
import type { AiProviderRequestConfig } from '~/core/types/ai.types';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { testProviderModel } from '~/server/infrastructure/ai/providers';

/** Sends one short request to a provider model. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<{
    provider: AiProviderRequestConfig;
    modelId: string;
  }>(event);

  return testProviderModel(body.provider, body.modelId ?? '');
});
