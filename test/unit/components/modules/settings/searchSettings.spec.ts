import { describe, expect, it } from 'vitest';
import { SETTINGS_SEARCH_ITEMS } from '~/components/modules/settings/constants';
import { searchSettingsItems } from '~/components/modules/settings/utils';

describe('searchSettingsItems', () => {
  it('returns empty list for blank queries', () => {
    expect(searchSettingsItems(SETTINGS_SEARCH_ITEMS, '')).toEqual([]);
    expect(searchSettingsItems(SETTINGS_SEARCH_ITEMS, '   ')).toEqual([]);
  });

  it('matches settings by label, keywords, and multi-token queries', () => {
    const safeModeResults = searchSettingsItems(
      SETTINGS_SEARCH_ITEMS,
      'safe mode'
    );
    expect(safeModeResults[0]?.id).toBe('quick-query-safe-mode');
    expect(safeModeResults[0]?.navName).toBe('Quick Query');

    const chatFontResults = searchSettingsItems(
      SETTINGS_SEARCH_ITEMS,
      'chat font'
    );
    expect(chatFontResults[0]?.id).toBe('ai-chat-ui');
    expect(chatFontResults[0]?.navName).toBe('AI');
    expect(chatFontResults[0]?.subTab).toBe('chat');

    const pasteJsonResults = searchSettingsItems(
      SETTINGS_SEARCH_ITEMS,
      'paste json'
    );
    expect(pasteJsonResults[0]?.id).toBe('backup-restore-json');
    expect(pasteJsonResults[0]?.navName).toBe('Backup & Restore');
    expect(pasteJsonResults[0]?.subTab).toBe('text');
  });

  it('excludes desktopOnly items when isDesktop is false', () => {
    const webMcpResults = searchSettingsItems(SETTINGS_SEARCH_ITEMS, 'mcp', {
      isDesktop: false,
    });
    expect(webMcpResults).toEqual([]);

    const desktopMcpResults = searchSettingsItems(
      SETTINGS_SEARCH_ITEMS,
      'mcp',
      {
        isDesktop: true,
      }
    );
    expect(desktopMcpResults.length).toBeGreaterThan(0);
    expect(desktopMcpResults[0]?.navName).toBe('MCP Server');
  });

  it('respects allowedNavNames filter', () => {
    const results = searchSettingsItems(SETTINGS_SEARCH_ITEMS, 'theme', {
      allowedNavNames: new Set(['Editor']),
    });
    expect(results.every(item => item.navName === 'Editor')).toBe(true);
    expect(results.length).toBeGreaterThan(0);
  });
});
