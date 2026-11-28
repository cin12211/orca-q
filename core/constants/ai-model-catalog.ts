import type { AiModelMetadata } from '../types/ai.types';

export interface AiModelCatalogEntry extends AiModelMetadata {
  /**
   * Matched against the model id, lower-cased, after dropping an
   * `org/` prefix (OpenRouter ids). A trailing `*` matches any suffix.
   */
  pattern: string;
}

/**
 * Bundled metadata snapshot (fill-only, like ZCode's catalog): it fills
 * fields the provider config does not set and never overrides a value the
 * user edited. First match wins, so list specific patterns first.
 */
export const AI_MODEL_CATALOG: AiModelCatalogEntry[] = [
  // Anthropic
  {
    pattern: 'claude-opus-*',
    contextWindow: 200_000,
    maxOutputTokens: 32_000,
    supportsImage: true,
    supportsPdf: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  {
    pattern: 'claude-sonnet-*',
    contextWindow: 200_000,
    maxOutputTokens: 64_000,
    supportsImage: true,
    supportsPdf: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  {
    pattern: 'claude-haiku-*',
    contextWindow: 200_000,
    maxOutputTokens: 64_000,
    supportsImage: true,
    supportsPdf: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  // OpenAI
  {
    pattern: 'gpt-5*',
    contextWindow: 400_000,
    maxOutputTokens: 128_000,
    supportsImage: true,
    supportsPdf: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  {
    pattern: 'gpt-4.1*',
    contextWindow: 1_047_576,
    maxOutputTokens: 32_768,
    supportsImage: true,
    supportsPdf: true,
    supportsToolCall: true,
    supportsReasoning: false,
  },
  {
    pattern: 'o3*',
    contextWindow: 200_000,
    maxOutputTokens: 100_000,
    supportsImage: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  {
    pattern: 'o4-mini*',
    contextWindow: 200_000,
    maxOutputTokens: 100_000,
    supportsImage: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  // xAI
  {
    pattern: 'grok-4*',
    contextWindow: 256_000,
    supportsImage: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  {
    pattern: 'grok-3*',
    contextWindow: 131_072,
    supportsToolCall: true,
  },
  // DeepSeek
  {
    pattern: 'deepseek-reasoner',
    contextWindow: 128_000,
    maxOutputTokens: 64_000,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  {
    pattern: 'deepseek-chat',
    contextWindow: 128_000,
    maxOutputTokens: 8_000,
    supportsToolCall: true,
    supportsReasoning: false,
  },
  // Moonshot Kimi
  {
    pattern: 'kimi-k2*',
    contextWindow: 256_000,
    supportsToolCall: true,
  },
  {
    pattern: 'kimi-latest',
    contextWindow: 128_000,
    supportsImage: true,
    supportsToolCall: true,
  },
  // Z.ai GLM (custom provider)
  {
    pattern: 'glm-4.6*',
    contextWindow: 200_000,
    maxOutputTokens: 128_000,
    supportsToolCall: true,
    supportsReasoning: true,
  },
  // Google through OpenAI-compatible gateways (OpenRouter)
  {
    pattern: 'gemini-2.5-*',
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    supportsImage: true,
    supportsPdf: true,
    supportsToolCall: true,
    supportsReasoning: true,
  },
];

/** Applied when neither the user nor the catalog knows the context size. */
export const AI_DEFAULT_CONTEXT_WINDOW = 128_000;
