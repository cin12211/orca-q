import { APICallError } from 'ai';
import { describe, expect, it, vi } from 'vitest';
import {
  AiApiType,
  AiProviderTemplateId,
  type AiProviderRequestConfig,
} from '~/core/types/ai.types';
import {
  AiProviderConfigError,
  buildAuthHeaders,
  createProviderModel,
  describeProviderError,
  listProviderModels,
  normalizeBaseUrl,
  parseModelList,
  testProviderModel,
} from '~/server/infrastructure/ai/providers';

const config = (
  overrides: Partial<AiProviderRequestConfig> = {}
): AiProviderRequestConfig => ({
  apiType: AiApiType.OpenAIChatCompletions,
  baseUrl: 'https://router.example.com/v1/',
  headers: {},
  apiKey: 'sk-test',
  templateId: AiProviderTemplateId.Custom,
  ...overrides,
});

describe('createProviderModel', () => {
  it('builds a model for each API type', () => {
    const chat = createProviderModel(config(), 'gpt-x') as {
      modelId: string;
      provider: string;
    };
    expect(chat.modelId).toBe('gpt-x');
    expect(chat.provider).toContain('custom');

    const responses = createProviderModel(
      config({ apiType: AiApiType.OpenAIResponses }),
      'gpt-5'
    ) as { provider: string };
    expect(responses.provider).toContain('responses');

    const anthropic = createProviderModel(
      config({ apiType: AiApiType.AnthropicMessages }),
      'claude-sonnet-5-5'
    ) as { provider: string };
    expect(anthropic.provider).toContain('anthropic');
  });

  it('rejects bad config', () => {
    expect(() => createProviderModel(null as never, 'm')).toThrow(
      AiProviderConfigError
    );
    expect(() =>
      createProviderModel(config({ baseUrl: 'ftp://x' }), 'm')
    ).toThrow('http(s) URL');
    expect(() => createProviderModel(config(), '  ')).toThrow(
      'No model is selected.'
    );
  });

  it('normalizes base URLs', () => {
    expect(normalizeBaseUrl(' https://a.b/v1// ')).toBe('https://a.b/v1');
  });
});

describe('model list', () => {
  it('parses common list shapes', () => {
    expect(
      parseModelList({ data: [{ id: 'b' }, { id: 'a' }, { id: 'a' }] })
    ).toEqual(['a', 'b']);
    expect(parseModelList({ models: [{ name: 'llama3' }] })).toEqual([
      'llama3',
    ]);
    expect(parseModelList(['x', { id: 'y' }, 3])).toEqual(['x', 'y']);
    expect(parseModelList({ nope: true })).toEqual([]);
  });

  it('sends the right auth headers per API type', () => {
    expect(buildAuthHeaders(config({ headers: { 'X-Org': '1' } }))).toEqual({
      Authorization: 'Bearer sk-test',
      'X-Org': '1',
    });
    expect(
      buildAuthHeaders(config({ apiType: AiApiType.AnthropicMessages }))
    ).toEqual({ 'x-api-key': 'sk-test', 'anthropic-version': '2023-06-01' });
    expect(buildAuthHeaders(config({ apiKey: '' }))).toEqual({});
  });

  it('fetches {baseUrl}/models', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: [{ id: 'gpt-6.1-sol' }] }))
    );
    await expect(
      listProviderModels(config(), fetchMock as unknown as typeof fetch)
    ).resolves.toEqual(['gpt-6.1-sol']);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://router.example.com/v1/models',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer sk-test' }),
      })
    );
  });

  it('surfaces provider errors', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: 'bad key' } }), {
          status: 401,
        })
    );
    await expect(
      listProviderModels(config(), fetchMock as unknown as typeof fetch)
    ).rejects.toThrow('401: bad key');
  });
});

describe('describeProviderError', () => {
  const apiError = (statusCode: number, body: string) =>
    new APICallError({
      message: 'failed',
      url: 'https://x',
      requestBodyValues: {},
      statusCode,
      responseBody: body,
    });

  it('maps HTTP failures', () => {
    expect(describeProviderError(apiError(401, '{"error":"nope"}'))).toBe(
      'Authentication failed (401): nope'
    );
    expect(describeProviderError(apiError(404, ''))).toContain(
      'check the base URL and model id'
    );
    expect(describeProviderError(apiError(429, '{"message":"quota"}'))).toBe(
      'Rate limited or out of quota (429): quota'
    );
  });

  it('maps network failures', () => {
    const error = new Error('fetch failed', {
      cause: { code: 'ENOTFOUND' },
    });
    expect(describeProviderError(error)).toContain('Cannot reach');
  });
});

describe('testProviderModel', () => {
  it('reports success with the reply', async () => {
    const generate = vi.fn(async () => ({ text: ' ok ' }));
    const result = await testProviderModel(
      config(),
      'gpt-x',
      generate as never
    );
    expect(result).toMatchObject({ ok: true, message: 'ok' });
    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({ maxOutputTokens: 64, maxRetries: 0 })
    );
  });

  it('reports failure with a readable message', async () => {
    const generate = vi.fn(async () => {
      throw new Error('boom');
    });
    const result = await testProviderModel(config(), 'm', generate as never);
    expect(result).toMatchObject({ ok: false, message: 'boom' });
  });
});
