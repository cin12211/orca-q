import { describe, expect, it, vi } from 'vitest';
import {
  QUIT_ACCELERATOR,
  QUIT_PROMPT,
  createQuitRequester,
  type QuitPromptResult,
} from '~/electron/quit-confirm';

const setup = ({
  confirmEnabled = true,
  prompt = { confirmed: true, dontAskAgain: false },
}: {
  confirmEnabled?: boolean | Error;
  prompt?: QuitPromptResult | (() => Promise<QuitPromptResult>);
} = {}) => {
  const deps = {
    isConfirmEnabled: vi.fn(async () => {
      if (confirmEnabled instanceof Error) throw confirmEnabled;
      return confirmEnabled;
    }),
    disableConfirm: vi.fn(async () => undefined),
    showPrompt: vi.fn(
      typeof prompt === 'function' ? prompt : async () => prompt
    ),
    quit: vi.fn(),
    onError: vi.fn(),
  };

  return { deps, requestQuit: createQuitRequester(deps) };
};

describe('quit confirmation', () => {
  it('uses Cmd+Q / Ctrl+Q and VS Code wording', () => {
    expect(QUIT_ACCELERATOR).toBe('CmdOrCtrl+Q');
    expect(QUIT_PROMPT.message).toBe('Are you sure you want to quit?');
    expect(QUIT_PROMPT.checkboxLabel).toBe('Do not ask me again');
  });

  it('quits without asking when Quit is clicked in a menu', async () => {
    const { deps, requestQuit } = setup();

    await expect(requestQuit({ fromKeyboard: false })).resolves.toBe(true);
    expect(deps.showPrompt).not.toHaveBeenCalled();
    expect(deps.quit).toHaveBeenCalledOnce();
  });

  it('asks on the keyboard shortcut and quits on confirm', async () => {
    const { deps, requestQuit } = setup();

    await expect(requestQuit({ fromKeyboard: true })).resolves.toBe(true);
    expect(deps.showPrompt).toHaveBeenCalledOnce();
    expect(deps.disableConfirm).not.toHaveBeenCalled();
    expect(deps.quit).toHaveBeenCalledOnce();
  });

  it('stays open on cancel', async () => {
    const { deps, requestQuit } = setup({
      prompt: { confirmed: false, dontAskAgain: true },
    });

    await expect(requestQuit({ fromKeyboard: true })).resolves.toBe(false);
    expect(deps.quit).not.toHaveBeenCalled();
    expect(deps.disableConfirm).not.toHaveBeenCalled();
  });

  it('turns the setting off when "Do not ask me again" is checked', async () => {
    const { deps, requestQuit } = setup({
      prompt: { confirmed: true, dontAskAgain: true },
    });

    await requestQuit({ fromKeyboard: true });

    expect(deps.disableConfirm).toHaveBeenCalledOnce();
    expect(deps.quit).toHaveBeenCalledOnce();
  });

  it('still quits if saving the setting fails', async () => {
    const { deps, requestQuit } = setup({
      prompt: { confirmed: true, dontAskAgain: true },
    });
    deps.disableConfirm.mockRejectedValueOnce(new Error('disk full'));

    await requestQuit({ fromKeyboard: true });

    expect(deps.onError).toHaveBeenCalled();
    expect(deps.quit).toHaveBeenCalledOnce();
  });

  it('quits straight away when the setting is off', async () => {
    const { deps, requestQuit } = setup({ confirmEnabled: false });

    await requestQuit({ fromKeyboard: true });

    expect(deps.showPrompt).not.toHaveBeenCalled();
    expect(deps.quit).toHaveBeenCalledOnce();
  });

  it('asks when the setting cannot be read', async () => {
    const { deps, requestQuit } = setup({ confirmEnabled: new Error('db') });

    await requestQuit({ fromKeyboard: true });

    expect(deps.onError).toHaveBeenCalled();
    expect(deps.showPrompt).toHaveBeenCalledOnce();
  });

  it('ignores a second Cmd+Q while the dialog is open', async () => {
    let resolvePrompt: (value: QuitPromptResult) => void = () => undefined;
    const { deps, requestQuit } = setup({
      prompt: () =>
        new Promise<QuitPromptResult>(resolve => {
          resolvePrompt = resolve;
        }),
    });

    const first = requestQuit({ fromKeyboard: true });
    await vi.waitFor(() => expect(deps.showPrompt).toHaveBeenCalledOnce());

    await expect(requestQuit({ fromKeyboard: true })).resolves.toBe(false);

    resolvePrompt({ confirmed: true, dontAskAgain: false });
    await expect(first).resolves.toBe(true);
    expect(deps.quit).toHaveBeenCalledOnce();
  });
});
