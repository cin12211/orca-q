import type { SettingsSearchItem } from '../types';

export interface SearchSettingsOptions {
  isDesktop?: boolean;
  allowedNavNames?: Set<string>;
}

const scoreItem = (
  item: SettingsSearchItem,
  tokens: string[],
  rawQuery: string
): number => {
  const label = item.label.toLowerCase();
  const navName = item.navName.toLowerCase();
  const subTabLabel = (item.subTabLabel ?? '').toLowerCase();
  const description = item.description.toLowerCase();
  const keywords = item.keywords.map(k => k.toLowerCase());
  const haystack = [label, navName, subTabLabel, description, ...keywords].join(
    ' '
  );

  if (!tokens.every(token => haystack.includes(token))) {
    return 0;
  }

  let score = 1;
  if (label === rawQuery) score += 100;
  else if (label.startsWith(rawQuery)) score += 60;
  else if (label.includes(rawQuery)) score += 40;

  if (navName === rawQuery) score += 35;
  else if (navName.startsWith(rawQuery)) score += 20;

  if (subTabLabel && subTabLabel.includes(rawQuery)) score += 25;

  for (const token of tokens) {
    if (label.includes(token)) score += 15;
    else if (keywords.some(k => k.includes(token))) score += 10;
    else if (navName.includes(token)) score += 8;
    else if (description.includes(token)) score += 4;
  }

  return score;
};

export const searchSettingsItems = (
  items: SettingsSearchItem[],
  query: string,
  options: SearchSettingsOptions = {}
): SettingsSearchItem[] => {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];

  const { isDesktop = true, allowedNavNames } = options;

  return items
    .filter(item => {
      if (item.desktopOnly && !isDesktop) return false;
      if (allowedNavNames && !allowedNavNames.has(item.navName)) return false;
      return true;
    })
    .map(item => ({
      item,
      score: scoreItem(item, tokens, trimmed),
    }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(entry => entry.item);
};
