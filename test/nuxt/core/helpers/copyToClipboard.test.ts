import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyToClipboard } from '~/core/helpers/copyData';

const originalClipboard = Object.getOwnPropertyDescriptor(
  navigator,
  'clipboard'
);

const setClipboard = (value: unknown) => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value,
  });
};

describe('copyToClipboard', () => {
  afterEach(() => {
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    }
    vi.restoreAllMocks();
  });

  it('uses the Clipboard API when it is there', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    expect(await copyToClipboard('SELECT 1')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('SELECT 1');
  });

  it('falls back to a hidden textarea on a page that is not a secure context', async () => {
    setClipboard(undefined);
    let copiedText = '';
    document.execCommand = vi.fn(() => {
      copiedText = (document.activeElement as HTMLTextAreaElement).value;
      return true;
    });

    expect(await copyToClipboard('this is prod')).toBe(true);
    expect(copiedText).toBe('this is prod');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('puts the textarea inside an open dialog so its focus trap keeps it', async () => {
    setClipboard(undefined);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const button = document.createElement('button');
    dialog.appendChild(button);
    document.body.appendChild(dialog);
    button.focus();

    let parent: Element | null = null;
    document.execCommand = vi.fn(() => {
      parent = document.activeElement?.parentElement ?? null;
      return true;
    });

    await copyToClipboard('this is prod');

    expect(parent).toBe(dialog);
    expect(document.activeElement).toBe(button);
    dialog.remove();
  });

  it('reports a failure when neither way works', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    document.execCommand = vi.fn(() => false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await copyToClipboard('x')).toBe(false);
  });
});
