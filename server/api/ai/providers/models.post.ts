import { defineEventHandler, readBody } from 'h3';
import type { AiProviderRequestConfig } from '~/core/types/ai.types';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import {
  describeProviderError,
  listProviderModels,
} from '~/server/infrastructure/ai/providers';

/**
 * Lists a provider's models (`GET {baseUrl}/models`). Errors come back as
 * data so the settings UI can show them next to the button.
 */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const body = await readBody<{ provider: AiProviderRequestConfig }>(event);

  try {
    return { ok: true, models: await listProviderModels(body.provider) };
  } catch (error) {
    return { ok: false, models: [], message: describeProviderError(error) };
  }
});
