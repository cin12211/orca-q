/**
 * Cmd+Q / Ctrl+Q confirmation, like VS Code's `window.confirmBeforeClose:
 * keyboardOnly`: only the keyboard shortcut asks. Clicking a Quit menu item,
 * Dock > Quit, closing the window, installing an update or an OS shutdown
 * quit straight away.
 *
 * Kept free of Electron imports so it can be unit tested.
 */

export const QUIT_ACCELERATOR = 'CmdOrCtrl+Q';

export const QUIT_PROMPT = {
  message: 'Are you sure you want to quit?',
  confirmLabel: 'Quit',
  cancelLabel: 'Cancel',
  checkboxLabel: 'Do not ask me again',
} as const;

export interface QuitPromptResult {
  confirmed: boolean;
  dontAskAgain: boolean;
}

export interface QuitRequesterDeps {
  /** Reads the persisted "Confirm before quitting" setting. */
  isConfirmEnabled: () => Promise<boolean>;
  /** Persists "Confirm before quitting" = false and tells the renderer. */
  disableConfirm: () => Promise<void>;
  showPrompt: () => Promise<QuitPromptResult>;
  quit: () => void;
  onError?: (error: unknown) => void;
}

export interface QuitRequestOptions {
  /** True when the Quit menu item fired from its accelerator (Cmd+Q / Ctrl+Q). */
  fromKeyboard: boolean;
}

export const createQuitRequester = (deps: QuitRequesterDeps) => {
  let isPrompting = false;

  return async ({ fromKeyboard }: QuitRequestOptions): Promise<boolean> => {
    if (isPrompting) {
      return false;
    }

    if (!fromKeyboard) {
      deps.quit();
      return true;
    }

    let shouldAsk = true;

    try {
      shouldAsk = await deps.isConfirmEnabled();
    } catch (error) {
      deps.onError?.(error);
    }

    if (!shouldAsk) {
      deps.quit();
      return true;
    }

    isPrompting = true;

    try {
      const result = await deps.showPrompt();

      if (!result.confirmed) {
        return false;
      }

      if (result.dontAskAgain) {
        try {
          await deps.disableConfirm();
        } catch (error) {
          deps.onError?.(error);
        }
      }

      deps.quit();
      return true;
    } finally {
      isPrompting = false;
    }
  };
};
