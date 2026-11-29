import { generateText } from 'ai';
import type { AiProviderRequestConfig } from '~/core/types/ai.types';
import { createProviderModel } from './create-model';
import { describeProviderError } from './provider-errors';

const TEST_TIMEOUT_MS = 30_000;

export interface AiModelTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

/**
 * Sends one tiny request through the same model factory the agent uses, so a
 * passing test means chat will reach this model (ZCode does the same).
 */
export async function testProviderModel(
  config: AiProviderRequestConfig,
  modelId: string,
  generate: typeof generateText = generateText
): Promise<AiModelTestResult> {
  const startedAt = Date.now();

  try {
    const result = await generate({
      model: createProviderModel(config, modelId),
      prompt: 'Reply with the single word: ok',
      // Reasoning models reject very small budgets, so leave some room.
      maxOutputTokens: 64,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(TEST_TIMEOUT_MS),
    });

    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      message: result.text.trim().slice(0, 80) || 'Connected',
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      message: describeProviderError(error),
    };
  }
}
