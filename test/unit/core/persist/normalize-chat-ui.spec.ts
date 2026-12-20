import { describe, expect, it } from 'vitest';
import {
  CHAT_CODE_FONT_SIZES,
  CHAT_FONT_SIZES,
  normalizeAppConfigState,
  snapToSize,
} from '~/core/persist/normalize';

describe('normalizeAppConfigState: chatUiConfigs', () => {
  it('defaults to 14px text, 13px code and the shimmer style', () => {
    expect(normalizeAppConfigState({}).chatUiConfigs).toEqual({
      fontSize: 14,
      codeFontSize: 13,
      thinkingStyle: 'shimmer',
    });
  });

  it('keeps saved sizes that are offered', () => {
    const { chatUiConfigs } = normalizeAppConfigState({
      chatUiConfigs: {
        fontSize: 18,
        codeFontSize: 17,
        thinkingStyle: 'scramble',
      },
    });
    expect(chatUiConfigs).toEqual({
      fontSize: 18,
      codeFontSize: 17,
      thinkingStyle: 'scramble',
    });
  });

  it('snaps sizes that are no longer offered and drops an unknown style', () => {
    const { chatUiConfigs } = normalizeAppConfigState({
      chatUiConfigs: { fontSize: 10, codeFontSize: 30, thinkingStyle: 'wave' },
    });
    expect(chatUiConfigs).toEqual({
      fontSize: 11,
      codeFontSize: 18,
      thinkingStyle: 'shimmer',
    });
  });
});

describe('snapToSize', () => {
  it('picks the nearest offered size, the smaller one on a tie', () => {
    expect(snapToSize(19, CHAT_FONT_SIZES, 14)).toBe(18);
    expect(snapToSize(13, CHAT_CODE_FONT_SIZES, 13)).toBe(13);
  });

  it('falls back when the value is not a number', () => {
    expect(snapToSize('big', CHAT_FONT_SIZES, 14)).toBe(14);
  });
});
