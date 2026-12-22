import {
  ThinkingStyle,
  SettingsComponentKey,
  NullOrderPreference,
  type SettingsNavItem,
  type TableAppearanceConfigs,
  type ChatUiConfigs,
} from '../types';

export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    name: 'Appearance',
    icon: 'hugeicons:paint-brush-02',
    componentKey: SettingsComponentKey.AppearanceConfig,
  },
  {
    name: 'Editor',
    icon: 'hugeicons:scroll',
    componentKey: SettingsComponentKey.EditorConfig,
  },
  {
    name: 'Quick Query',
    icon: 'hugeicons:grid-table',
    componentKey: SettingsComponentKey.QuickQueryConfig,
  },
  {
    name: 'AI',
    icon: 'hugeicons:ai-brain-01',
    componentKey: SettingsComponentKey.AiConfig,
  },
  {
    name: 'Desktop',
    icon: 'hugeicons:computer',
    componentKey: SettingsComponentKey.DesktopConfig,
    desktopOnly: true,
  },
  {
    name: 'MCP Server',
    icon: 'hugeicons:mcp-server',
    componentKey: SettingsComponentKey.McpServerConfig,
    desktopOnly: true,
  },
  {
    name: 'Environment Tags',
    icon: 'hugeicons:tag-01',
    componentKey: SettingsComponentKey.EnvironmentTagsConfig,
  },
  {
    name: 'Backup & Restore',
    icon: 'hugeicons:file-management',
    componentKey: SettingsComponentKey.BackupRestoreConfig,
  },
  // { name: 'Language & region', icon: 'hugeicons:globe', disable: true },
  // { name: 'Privacy & visibility', icon: 'hugeicons:lock', disable: true },
  // { name: 'Advanced', icon: 'hugeicons:settings-01', disable: true },
];

export const TABLE_ROW_HEIGHT_RANGE = {
  min: 20,
  max: 60,
  step: 1,
  default: 32,
};

export const TABLE_FONT_SIZE_OPTIONS: Array<{ label: string; value: number }> =
  [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(n => ({
    label: `${n}px`,
    value: n,
  }));

export const TABLE_HEADER_FONT_SIZE_OPTIONS: Array<{
  label: string;
  value: number;
}> = [10, 11, 12, 13, 14, 15, 16, 17, 18].map(n => ({
  label: `${n}px`,
  value: n,
}));

export const HEADER_FONT_WEIGHT_OPTIONS: Array<{
  label: string;
  value: number;
}> = [
  { label: 'Normal', value: 400 },
  { label: 'Medium', value: 500 },
  { label: 'Semi Bold', value: 600 },
  { label: 'Bold', value: 700 },
  { label: 'Extra Bold', value: 800 },
  { label: 'Black', value: 900 },
];

export const NULL_ORDER_OPTIONS: Array<{
  label: string;
  value: NullOrderPreference;
}> = [
  { label: 'Unset', value: NullOrderPreference.Unset },
  { label: 'Nulls First', value: NullOrderPreference.NullsFirst },
  { label: 'Nulls Last', value: NullOrderPreference.NullsLast },
];

export const DEFAULT_NULL_ORDER_PREFERENCE = NullOrderPreference.Unset;

// The saved config is snapped to these lists on load, so they live with it.
export {
  CHAT_CODE_FONT_SIZES,
  CHAT_FONT_SIZES,
} from '~/core/persist/normalize';

export const THEME_MODE_OPTIONS = [
  { label: 'Light', value: 'light', icon: 'hugeicons:sun-03' },
  { label: 'Dark', value: 'dark', icon: 'hugeicons:moon-02' },
  { label: 'System', value: 'system', icon: 'hugeicons:solar-system' },
] as const;

export type ThemeMode = (typeof THEME_MODE_OPTIONS)[number]['value'];

export const DEFAULT_TABLE_APPEARANCE_CONFIGS: TableAppearanceConfigs = {
  fontSize: 12,
  rowHeight: 25,
  cellSpacing: 2.8,
  nullOrderPreference: DEFAULT_NULL_ORDER_PREFERENCE,
  accentColorLight: '#2196F3',
  accentColorDark: '#2196F3',
  headerFontSize: 12,
  headerFontWeight: 700,
  headerBackgroundColorLight: '',
  headerBackgroundColorDark: '',
};

export const DEFAULT_CHAT_UI_CONFIG: ChatUiConfigs = {
  fontSize: 14,
  codeFontSize: 13,
  thinkingStyle: ThinkingStyle.Shimmer,
};

export const THINKING_STYLE_OPTIONS: Array<{
  label: string;
  value: ThinkingStyle;
}> = [
  {
    label: 'Shimmer',
    value: ThinkingStyle.Shimmer,
  },
  {
    label: 'Scramble',
    value: ThinkingStyle.Scramble,
  },
];

export const SPACE_DISPLAY_OPTIONS = [
  { label: 'Compact', value: 'compact', icon: '' },
  { label: 'Default', value: 'default', icon: '' },
  { label: 'Spacious', value: 'spacious', icon: '' },
] as const;

export const DEFAULT_SPACE_DISPLAY = 'default' as const;

export const DEFAULT_SETTINGS_NAV_NAME = 'Appearance';

export const AI_SETTINGS_TABS = [
  'providers',
  'local',
  'chat',
  'skills',
  'memory',
  'logs',
] as const;
export const DEFAULT_AI_SETTINGS_TAB = 'providers' as const;

export const RESTORE_DATA_TABS = ['file', 'text'] as const;
export const DEFAULT_RESTORE_DATA_TAB = 'file' as const;
