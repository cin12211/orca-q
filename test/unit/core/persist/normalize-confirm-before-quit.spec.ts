import { describe, expect, it } from 'vitest';
import {
  createDefaultAppConfigState,
  normalizeAppConfigState,
} from '~/core/persist/normalize';

describe('normalizeAppConfigState: confirm before quitting', () => {
  it('defaults to asking before quitting', () => {
    expect(createDefaultAppConfigState().confirmBeforeQuit).toBe(true);
    expect(normalizeAppConfigState({}).confirmBeforeQuit).toBe(true);
  });

  it('keeps a turned-off setting through a save/load round trip', () => {
    const saved = normalizeAppConfigState({
      ...createDefaultAppConfigState(),
      confirmBeforeQuit: false,
    });

    const loaded = normalizeAppConfigState(JSON.parse(JSON.stringify(saved)));

    expect(loaded.confirmBeforeQuit).toBe(false);
  });

  it('ignores a value that is not a boolean', () => {
    expect(
      normalizeAppConfigState({
        confirmBeforeQuit: 'no' as unknown as boolean,
      }).confirmBeforeQuit
    ).toBe(true);
  });
});
