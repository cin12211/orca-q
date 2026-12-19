import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import { AiApiType, type AiProviderRequestConfig } from '~/core/types/ai.types';

export class AiProviderConfigError extends Error {}

/** Trims a trailing slash so `${baseUrl}/models` never doubles it. */
export const normalizeBaseUrl = (baseUrl: string): string =>
  baseUrl.trim().replace(/\/+$/, '');

export function assertProviderConfig(
  config: AiProviderRequestConfig | null | undefined
): asserts config is AiProviderRequestConfig {
  if (!config) {
    throw new AiProviderConfigError('No AI provider is selected.');
  }

  try {
    const url = new URL(normalizeBaseUrl(config.baseUrl));
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error('protocol');
    }
  } catch {
    throw new AiProviderConfigError(
      'The provider base URL must be an http(s) URL.'
    );
  }

  if (!Object.values(AiApiType).includes(config.apiType)) {
    throw new AiProviderConfigError(
      `Unsupported API type: ${String(config.apiType)}`
    );
  }
}

/**
 * Builds an AI SDK model for a registry provider. Every API type takes the
 * provider's base URL and headers, so proxies and gateways work the same as
 * first-party endpoints.
 */
export function createProviderModel(
  config: AiProviderRequestConfig,
  modelId: string
): LanguageModel {
  assertProviderConfig(config);

  if (!modelId.trim()) {
    throw new AiProviderConfigError('No model is selected.');
  }

  const baseURL = normalizeBaseUrl(config.baseUrl);
  const headers = { ...config.headers };
  // Local servers (Ollama, LM Studio) take any key but the SDKs require one.
  const apiKey = config.apiKey || 'not-needed';

  switch (config.apiType) {
    case AiApiType.AnthropicMessages:
      return createAnthropic({ baseURL, apiKey, headers })(modelId);
    case AiApiType.OpenAIResponses:
      return createOpenAI({ baseURL, apiKey, headers }).responses(modelId);
    case AiApiType.OpenAIChatCompletions:
      return createOpenAICompatible({
        name: config.templateId,
        baseURL,
        apiKey,
        headers,
        includeUsage: true,
      }).chatModel(modelId);
  }
}
