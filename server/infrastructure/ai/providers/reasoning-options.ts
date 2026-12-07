import {
  AiApiType,
  AiReasoningEffort,
  type AiProviderRequestConfig,
} from '~/core/types/ai.types';

type ProviderOptions = Record<string, Record<string, unknown>>;

/** Anthropic thinking budgets (tokens) per effort level. */
export const ANTHROPIC_THINKING_BUDGETS: Record<
  'low' | 'medium' | 'high',
  number
> = {
  low: 2_048,
  medium: 8_192,
  high: 24_576,
};

/**
 * Maps the chat's thinking level to each API's own option. `auto` leaves the
 * provider default; `off` turns thinking down as far as each API allows.
 */
export function buildReasoningProviderOptions(
  config: Pick<AiProviderRequestConfig, 'apiType'>,
  effort: AiReasoningEffort | undefined
): ProviderOptions | undefined {
  if (!effort || effort === AiReasoningEffort.Auto) return undefined;

  switch (config.apiType) {
    case AiApiType.AnthropicMessages:
      return effort === AiReasoningEffort.Off
        ? { anthropic: { thinking: { type: 'disabled' } } }
        : {
            anthropic: {
              thinking: {
                type: 'enabled',
                budgetTokens: ANTHROPIC_THINKING_BUDGETS[effort],
              },
            },
          };
    case AiApiType.OpenAIResponses:
      return effort === AiReasoningEffort.Off
        ? { openai: { reasoningEffort: 'minimal' } }
        : { openai: { reasoningEffort: effort, reasoningSummary: 'auto' } };
    case AiApiType.OpenAIChatCompletions:
      // Compatible servers differ on "off": leave it to the server default.
      return effort === AiReasoningEffort.Off
        ? undefined
        : { openaiCompatible: { reasoningEffort: effort } };
  }
}

/** `claude --effort` values; Claude Code has no "off". */
export function claudeEffortArg(
  effort?: AiReasoningEffort
): string | undefined {
  return effort === AiReasoningEffort.Low ||
    effort === AiReasoningEffort.Medium ||
    effort === AiReasoningEffort.High
    ? effort
    : undefined;
}

/** Codex `model_reasoning_effort` values ("off" is Codex's "minimal"). */
export function codexEffortValue(
  effort?: AiReasoningEffort
): string | undefined {
  if (!effort || effort === AiReasoningEffort.Auto) return undefined;
  return effort === AiReasoningEffort.Off ? 'minimal' : effort;
}
