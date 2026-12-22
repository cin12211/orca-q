import type { EditorTheme } from '~/components/base/code-editor/constants';

export enum SettingsComponentKey {
  DesktopConfig = 'DesktopConfig',
  EditorConfig = 'EditorConfig',
  QuickQueryConfig = 'QuickQueryConfig',
  AgentConfig = 'AgentConfig',
  AiConfig = 'AiConfig',
  AppearanceConfig = 'AppearanceConfig',
  TableAppearanceConfig = 'TableAppearanceConfig',
  BackupRestoreConfig = 'BackupRestoreConfig',
  EnvironmentTagsConfig = 'EnvironmentTagsConfig',
  McpServerConfig = 'McpServerConfig',
}

export type SettingsNavItem = {
  name: string;
  icon: string;
  componentKey?: SettingsComponentKey;
  disable?: boolean;
  desktopOnly?: boolean;
};

export enum ThinkingStyle {
  Shimmer = 'shimmer',
  Scramble = 'scramble',
}

export interface CodeEditorConfigs {
  theme: EditorTheme;
  fontSize: number;
  showMiniMap: boolean;
  indentation: boolean;
}

export interface ChatUiConfigs {
  fontSize: number;
  codeFontSize: number;
  thinkingStyle: ThinkingStyle;
}

export interface CustomLayoutSizeEntry {
  panels: number[];
  innerPanels: number[];
}

export enum NullOrderPreference {
  Unset = 'unset',
  NullsFirst = 'nulls-first',
  NullsLast = 'nulls-last',
}

export interface TableAppearanceConfigs {
  // Row
  fontSize: number;
  rowHeight: number;
  cellSpacing: number;
  nullOrderPreference: NullOrderPreference;
  accentColorLight: string;
  accentColorDark: string;
  // Header
  headerFontSize: number;
  headerFontWeight: number;
  headerBackgroundColorLight: string;
  headerBackgroundColorDark: string;
}

export enum SpaceDisplay {
  Compact = 'compact',
  Default = 'default',
  Spacious = 'spacious',
}

export type AiSettingsTab =
  | 'providers'
  | 'local'
  | 'chat'
  | 'skills'
  | 'memory'
  | 'logs';

export type RestoreDataTab = 'file' | 'text';

export interface SettingsSearchItem {
  id: string;
  label: string;
  description: string;
  navName: string;
  subTab?: string;
  subTabLabel?: string;
  sectionId?: string;
  keywords: string[];
  desktopOnly?: boolean;
}
