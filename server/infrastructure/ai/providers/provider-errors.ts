import { APICallError } from 'ai';
import { AiProviderConfigError } from './create-model';

/** Turns provider/network failures into one line the settings UI can show. */
export function describeProviderError(error: unknown): string {
  if (error instanceof AiProviderConfigError) return error.message;

  if (APICallError.isInstance(error)) {
    const status = error.statusCode;
    const detail = extractProviderMessage(error.responseBody) ?? error.message;

    if (status === 401 || status === 403) {
      return `Authentication failed (${status}): ${detail}`;
    }
    if (status === 404) {
      return `Not found (404): check the base URL and model id. ${detail}`;
    }
    if (status === 429) {
      return `Rate limited or out of quota (429): ${detail}`;
    }
    return status ? `${status}: ${detail}` : detail;
  }

  if (error instanceof Error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return 'The provider did not answer in time.';
    }
    const cause = (error as Error & { cause?: { code?: string } }).cause;
    if (cause?.code === 'ENOTFOUND' || cause?.code === 'ECONNREFUSED') {
      return `Cannot reach the provider (${cause.code}). Check the base URL.`;
    }
    return error.message;
  }

  return String(error);
}

export function extractProviderMessage(body: unknown): string | undefined {
  if (typeof body !== 'string' || !body.trim()) return undefined;

  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: unknown } | string;
      message?: unknown;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (typeof parsed.error?.message === 'string') return parsed.error.message;
    if (typeof parsed.message === 'string') return parsed.message;
  } catch {
    // Not JSON: fall through to a trimmed body.
  }

  return body.trim().slice(0, 300);
}
