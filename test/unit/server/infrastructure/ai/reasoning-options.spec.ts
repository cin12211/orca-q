import { describe, expect, it } from 'vitest';
import { AiApiType, AiReasoningEffort } from '~/core/types/ai.types';
import {
  buildClaudeArgs,
  buildCodexArgs,
} from '~/server/infrastructure/ai/cli-agents';
import {
  buildReasoningProviderOptions,
  claudeEffortArg,
  codexEffortValue,
} from '~/server/infrastructure/ai/providers';

const api = (apiType: AiApiType) => ({ apiType });

describe('buildReasoningProviderOptions', () => {
  it('sends nothing on auto', () => {
    expect(
      buildReasoningProviderOptions(
        api(AiApiType.OpenAIResponses),
        AiReasoningEffort.Auto
      )
    ).toBeUndefined();
    expect(
      buildReasoningProviderOptions(api(AiApiType.OpenAIResponses), undefined)
    ).toBeUndefined();
  });

  it('maps OpenAI Responses effort and asks for a summary', () => {
    expect(
      buildReasoningProviderOptions(
        api(AiApiType.OpenAIResponses),
        AiReasoningEffort.High
      )
    ).toEqual({
      openai: { reasoningEffort: 'high', reasoningSummary: 'auto' },
    });
    expect(
      buildReasoningProviderOptions(
        api(AiApiType.OpenAIResponses),
        AiReasoningEffort.Off
      )
    ).toEqual({
      openai: { reasoningEffort: 'minimal' },
    });
  });

  it('maps Anthropic thinking budgets', () => {
    expect(
      buildReasoningProviderOptions(
        api(AiApiType.AnthropicMessages),
        AiReasoningEffort.Medium
      )
    ).toEqual({
      anthropic: { thinking: { type: 'enabled', budgetTokens: 8192 } },
    });
    expect(
      buildReasoningProviderOptions(
        api(AiApiType.AnthropicMessages),
        AiReasoningEffort.Off
      )
    ).toEqual({
      anthropic: { thinking: { type: 'disabled' } },
    });
  });

  it('maps OpenAI-compatible effort and leaves "off" to the server', () => {
    expect(
      buildReasoningProviderOptions(
        api(AiApiType.OpenAIChatCompletions),
        AiReasoningEffort.Low
      )
    ).toEqual({
      openaiCompatible: { reasoningEffort: 'low' },
    });
    expect(
      buildReasoningProviderOptions(
        api(AiApiType.OpenAIChatCompletions),
        AiReasoningEffort.Off
      )
    ).toBeUndefined();
  });
});

describe('CLI effort flags', () => {
  const input = {
    binaryPath: '/bin/x',
    prompt: 'p',
    systemPrompt: 's',
    modelId: 'default',
    mcpUrl: 'http://127.0.0.1/mcp',
    mcpToken: 't',
    cwd: '/tmp',
    env: {},
  };

  it('passes --effort to Claude Code except for off/auto', () => {
    expect(
      buildClaudeArgs(
        { ...input, effort: AiReasoningEffort.High },
        '/m.json'
      ).join(' ')
    ).toContain('--effort high');
    expect(
      buildClaudeArgs({ ...input, effort: AiReasoningEffort.Off }, '/m.json')
    ).not.toContain('--effort');
    expect(claudeEffortArg(AiReasoningEffort.Auto)).toBeUndefined();
  });

  it('passes model_reasoning_effort to Codex', () => {
    expect(
      buildCodexArgs({ ...input, effort: AiReasoningEffort.Medium }).join(' ')
    ).toContain('model_reasoning_effort="medium"');
    expect(codexEffortValue(AiReasoningEffort.Off)).toBe('minimal');
    expect(
      buildCodexArgs({ ...input, effort: AiReasoningEffort.Auto }).join(' ')
    ).not.toContain('model_reasoning_effort');
  });
});
