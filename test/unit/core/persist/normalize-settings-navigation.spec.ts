import { describe, expect, it } from 'vitest';
import {
  createDefaultAppConfigState,
  normalizeAppConfigState,
} from '~/core/persist/normalize';

describe('normalizeAppConfigState: settingsNavigation', () => {
  it('defaults to Appearance with empty subTabs', () => {
    expect(normalizeAppConfigState({}).settingsNavigation).toEqual({
      activeNav: 'Appearance',
      subTabs: {},
    });
  });

  it('preserves activeNav and subTabs through JSON round trip', () => {
    const saved = normalizeAppConfigState({
      ...createDefaultAppConfigState(),
      settingsNavigation: {
        activeNav: 'AI',
        subTabs: {
          AI: 'chat',
          'Backup & Restore': 'text',
        },
      },
    });

    const loaded = normalizeAppConfigState(JSON.parse(JSON.stringify(saved)));

    expect(loaded.settingsNavigation).toEqual({
      activeNav: 'AI',
      subTabs: {
        AI: 'chat',
        'Backup & Restore': 'text',
      },
    });
  });

  it('sanitizes invalid activeNav and malformed subTabs entries', () => {
    const normalized = normalizeAppConfigState({
      settingsNavigation: {
        activeNav: '   ',
        subTabs: {
          AI: 'local',
          emptyValue: '   ',
          '': 'ignored',
          badType: 123,
          nullValue: null,
        },
      },
    });

    expect(normalized.settingsNavigation).toEqual({
      activeNav: 'Appearance',
      subTabs: {
        AI: 'local',
      },
    });
  });
});
