import { ipcMain, safeStorage } from 'electron';

/** Must match AI_ENCRYPTED_KEY_PREFIX in core/constants/ai-provider-templates.ts. */
const ENCRYPTED_PREFIX = 'orcaq-safe:v1:';

/**
 * Encrypts AI provider keys with the OS keychain (Keychain on macOS, DPAPI
 * on Windows, libsecret on Linux) so the persisted app config never holds
 * them in plain text. Without a keychain backend the renderer keeps the
 * plain key and warns the user.
 */
export function registerSecretHandlers(): void {
  ipcMain.handle('secrets:is-available', () =>
    safeStorage.isEncryptionAvailable()
  );

  ipcMain.handle('secrets:encrypt', (_event, value: unknown) => {
    if (typeof value !== 'string' || !value) return '';
    if (value.startsWith(ENCRYPTED_PREFIX)) return value;
    if (!safeStorage.isEncryptionAvailable()) return value;

    return (
      ENCRYPTED_PREFIX + safeStorage.encryptString(value).toString('base64')
    );
  });

  ipcMain.handle('secrets:decrypt', (_event, value: unknown) => {
    if (typeof value !== 'string' || !value) return '';
    if (!value.startsWith(ENCRYPTED_PREFIX)) return value;

    try {
      return safeStorage.decryptString(
        Buffer.from(value.slice(ENCRYPTED_PREFIX.length), 'base64')
      );
    } catch {
      // Keychain reset or data copied from another machine.
      return '';
    }
  });
}
