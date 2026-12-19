import { AiReasoningEffort } from '~/core/types/ai.types';

/**
 * The effort to send for a model: the user's pick when the model accepts it,
 * otherwise Auto (the model's own default). `efforts` is absent when unknown.
 */
export function resolveAgentEffort(
  effort: AiReasoningEffort,
  efforts?: AiReasoningEffort[]
): AiReasoningEffort {
  if (!efforts || effort === AiReasoningEffort.Auto) return effort;
  return efforts.includes(effort) ? effort : AiReasoningEffort.Auto;
}
