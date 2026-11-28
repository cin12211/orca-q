import { AiApiType, type AiProviderRequestConfig } from '~/core/types/ai.types';
import { assertProviderConfig, normalizeBaseUrl } from './create-model';
import { extractProviderMessage } from './provider-errors';

const LIST_TIMEOUT_MS = 15_000;
const ANTHROPIC_VERSION = '2023-06-01';

export function buildAuthHeaders(
  config: AiProviderRequestConfig
): Record<string, string> {
  const auth: Record<string, string> =
    config.apiType === AiApiType.AnthropicMessages
      ? config.apiKey
        ? { 'x-api-key': config.apiKey, 'anthropic-version': ANTHROPIC_VERSION }
        : { 'anthropic-version': ANTHROPIC_VERSION }
      : config.apiKey
        ? { Authorization: `Bearer ${config.apiKey}` }
        : {};

  return { ...auth, ...config.headers };
}

/**
 * Reads model ids from the usual list shapes: OpenAI/Anthropic
 * `{ data: [{ id }] }`, Ollama-style `{ models: [{ name | id }] }`, or a bare
 * array.
 */
export function parseModelList(payload: unknown): string[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? ((payload as { data?: unknown; models?: unknown }).data ??
        (payload as { models?: unknown }).models)
      : undefined;

  if (!Array.isArray(list)) return [];

  const ids = list
    .map(item => {
      if (typeof item === 'string') return item;
      if (!item || typeof item !== 'object') return '';
      const record = item as { id?: unknown; name?: unknown };
      return typeof record.id === 'string'
        ? record.id
        : typeof record.name === 'string'
          ? record.name
          : '';
    })
    .map(id => id.trim())
    .filter(Boolean);

  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}

export async function listProviderModels(
  config: AiProviderRequestConfig,
  fetchImpl: typeof fetch = fetch
): Promise<string[]> {
  assertProviderConfig(config);

  const response = await fetchImpl(
    `${normalizeBaseUrl(config.baseUrl)}/models`,
    {
      headers: { Accept: 'application/json', ...buildAuthHeaders(config) },
      signal: AbortSignal.timeout(LIST_TIMEOUT_MS),
    }
  );

  const text = await response.text();

  if (!response.ok) {
    const detail = extractProviderMessage(text) ?? response.statusText;
    throw new Error(`${response.status}: ${detail}`);
  }

  try {
    return parseModelList(JSON.parse(text));
  } catch {
    throw new Error('The provider returned a model list that is not JSON.');
  }
}
