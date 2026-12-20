import { describe, expect, it } from 'vitest';
import { resolveAgentEffort } from '~/components/modules/agent/utils/resolveAgentEffort';
import { AiReasoningEffort } from '~/core/types/ai.types';

describe('resolveAgentEffort', () => {
  it('keeps the pick when the model accepts it or does not say', () => {
    expect(
      resolveAgentEffort(AiReasoningEffort.High, [AiReasoningEffort.High])
    ).toBe(AiReasoningEffort.High);
    expect(resolveAgentEffort(AiReasoningEffort.Off)).toBe(
      AiReasoningEffort.Off
    );
  });

  it('falls back to Auto for a level the model refuses', () => {
    expect(
      resolveAgentEffort(AiReasoningEffort.Off, [
        AiReasoningEffort.Low,
        AiReasoningEffort.High,
      ])
    ).toBe(AiReasoningEffort.Auto);
  });
});
