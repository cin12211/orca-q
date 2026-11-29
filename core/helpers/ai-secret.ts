import { isEncryptedApiKey } from './ai-provider';

const secretsApi = () =>
  typeof window === 'undefined' ? undefined : window.electronAPI?.secrets;

/**
 * Encrypts a key for persistence on desktop. NPX has no OS keychain bridge,
 * so the key is kept as typed (the settings UI says so).
 */
export async function protectApiKey(value: string): Promise<string> {
  const trimmed = value.trim();
  const api = secretsApi();
  if (!trimmed || !api) return trimmed;

  return api.encrypt(trimmed);
}

/** Returns the plain key to send with a request ('' when unreadable). */
export async function revealApiKey(value: string): Promise<string> {
  if (!value) return '';
  if (!isEncryptedApiKey(value)) return value;

  const api = secretsApi();
  return api ? api.decrypt(value) : '';
}

export async function isKeychainAvailable(): Promise<boolean> {
  const api = secretsApi();
  return api ? api.isAvailable() : false;
}
