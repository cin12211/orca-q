/**
 * Single source of truth for AppConfig / AgentState normalize logic.
 *
 * ZERO browser-specific imports — this file compiles in both the Nuxt
 * renderer context AND the Electron main process (electron/tsconfig.json).
 *
 * Consumers:
 *  - core/persist/store-state.ts  (web renderer — imports & re-exports)
 *  - electron/persist/utils/normalizeState.ts  (Electron main — thin re-export)
 *
 * ALL enums, interfaces, default constants, helpers, and normalize functions
 * are defined here. Do NOT import from ~/components/ or ~/core/stores/ —
 * those pull in browser-bundled code that crashes the Electron main process.
 */
import {
  createDefaultAiLocalToolsConfigs,
  migrateLegacyAgentConfig,
  normalizeAiLocalToolsConfigs,
  normalizeAiProviders,
  normalizeAiSelection,
  resolveAiSelection,
} from '../helpers/ai-provider';
import {
  AiReasoningEffort,
  type AiLocalToolsConfigs,
  type AiProviderConfig,
  type AiSelection,
} from '../types/ai.types';

// ── Enums ─────────────────────────────────────────────────────────────────────

export enum EditorTheme {
  AyuLight = 'ayu-light',
  AyuDark = 'ayu-dark',
  AyuMirage = 'ayu-mirage',
  NoctisLilac = 'noctis-lilac',
  RosePineDawn = 'rose-pine-dawn',
  Tomorrow = 'tomorrow',
  OrcaLight = 'orca-light',
  Barf = 'barf',
  Bespin = 'bespin',
  Dracula = 'dracula',
  OrcaDark = 'orca-dark',
}

export enum RawQueryEditorLayout {
  horizontal = 'horizontal',
  horizontalWithVariables = 'horizontalWithVariables',
  vertical = 'vertical',
}

export enum ThinkingStyle {
  Shimmer = 'shimmer',
  Scramble = 'scramble',
}

export enum SpaceDisplay {
  Compact = 'compact',
  Default = 'default',
  Spacious = 'spacious',
}

export enum ErdLayoutAlgorithm {
  Default = 'default',
  LeftRight = 'left-right',
  Pipeline = 'pipeline',
  Snowflake = 'snowflake',
  Compact = 'compact',
}

export enum NullOrderPreference {
  Unset = 'unset',
  NullsFirst = 'nulls-first',
  NullsLast = 'nulls-last',
}

export enum McpConnectionAccess {
  Off = 'off',
  Read = 'read',
  Write = 'write',
}

// ── Shared interfaces ─────────────────────────────────────────────────────────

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

export interface TableAppearanceConfigs {
  fontSize: number;
  rowHeight: number;
  cellSpacing: number;
  nullOrderPreference: NullOrderPreference;
  accentColorLight: string;
  accentColorDark: string;
  headerFontSize: number;
  headerFontWeight: number;
  headerBackgroundColorLight: string;
  headerBackgroundColorDark: string;
}

/**
 * An MCP session is what an MCP client authenticates as with its bearer
 * token. Sessions live in their own `mcp_sessions` table (desktop SQLite);
 * the token stays viewable in Settings because the data never leaves the
 * user's machine.
 * A connection's access comes from `connectionAccess`, then from its
 * workspace in `workspaceAccess`, otherwise it is off.
 * With `requireToken: false`, requests without a token use this session;
 * at most one session may do that.
 */
export interface McpSession {
  id: string;
  name: string;
  token: string;
  requireToken: boolean;
  createdAt: string;
  updatedAt?: string;
  workspaceAccess: Record<string, McpConnectionAccess>;
  connectionAccess: Record<string, McpConnectionAccess>;
}

/** Built-in MCP server switch (desktop only); sessions are stored separately. */
export interface McpServerConfigs {
  enabled: boolean;
}

export interface CustomLayoutSizeEntry {
  panels: number[];
  innerPanels: number[];
}

export interface CustomLayoutDefinition {
  id: string;
  name: string;
  direction: string;
  panels: unknown[];
  innerSplit?: unknown;
  createdAt: number;
}

/**
 * Loose-typed — avoids importing AI SDK message types that are
 * browser-bundled. Structurally compatible with the stricter
 * AgentHistorySession type in components/modules/agent/types/.
 */
export interface AgentHistorySession {
  id: string;
  title: string;
  preview: string;
  createdAt: string;
  updatedAt: string;
  provider: string;
  model: string;
  showReasoning: boolean;
  messages: Record<string, unknown>[];
  workspaceId?: string;
}

export interface SettingsNavigationState {
  activeNav: string;
  subTabs: Record<string, string>;
}

export interface AppConfigPersistedState {
  id: string;
  layoutSize: number[];
  historyLayoutSize: number[];
  bodySize: number[];
  historyBodySize: number[];
  codeEditorLayout: RawQueryEditorLayout;
  editorLayoutSizes: [number, number];
  editorLayoutInnerVariableSizes: [number, number];
  codeEditorConfigs: CodeEditorConfigs;
  chatUiConfigs: ChatUiConfigs;
  aiProviders: AiProviderConfig[];
  aiSelection: AiSelection | null;
  aiLocalTools: AiLocalToolsConfigs;
  aiReasoningEffort: AiReasoningEffort;
  quickQuerySafeModeEnabled: boolean;
  autoDownloadUpdates: boolean;
  /** Desktop: ask before Cmd+Q / Ctrl+Q quits the app. */
  confirmBeforeQuit: boolean;
  spaceDisplay: SpaceDisplay;
  erdLayoutAlgorithm: ErdLayoutAlgorithm;
  tableAppearanceConfigs: TableAppearanceConfigs;
  customLayouts: CustomLayoutDefinition[];
  activeCustomLayoutId: string | null;
  customLayoutSizes: Record<string, CustomLayoutSizeEntry>;
  mcpServerConfigs: McpServerConfigs;
  settingsNavigation: SettingsNavigationState;
}

export interface AgentPersistedState {
  id: string;
  selectedNodeId: string;
  draftShowReasoning: boolean;
  activeHistoryId: string | null;
  showAttachmentPanel: boolean;
  histories: AgentHistorySession[];
}

// ── Well-known persist IDs ────────────────────────────────────────────────────

export const APP_CONFIG_PERSIST_ID = 'app-config';
export const AGENT_STATE_PERSIST_ID = 'agent-state';

// ── Default constants (private) ───────────────────────────────────────────────

const RawQueryEditorDefaultSize = {
  content: 70,
  variables: 30,
  result: 30,
} as const;

const DEFAULT_APP_LAYOUT_SIZE = [30, 70, 0] as number[];
const DEFAULT_BODY_LAYOUT_SIZE = [100, 0] as number[];
const DEFAULT_EDITOR_LAYOUT_SIZES: [number, number] = [
  RawQueryEditorDefaultSize.content,
  RawQueryEditorDefaultSize.result,
];
const DEFAULT_EDITOR_INNER_VARIABLE_SIZES: [number, number] = [
  RawQueryEditorDefaultSize.content,
  RawQueryEditorDefaultSize.variables,
];

const DEFAULT_EDITOR_CONFIG = {
  fontSize: 10,
  showMiniMap: false,
  indentation: false,
  theme: EditorTheme.Tomorrow,
};

/** Sizes offered in Settings › AI › Chat, in px. */
export const CHAT_FONT_SIZES = [11, 12, 13, 14, 15, 16, 17, 18, 20];
export const CHAT_CODE_FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 17, 18];

const DEFAULT_CHAT_UI_CONFIG = {
  fontSize: 14,
  codeFontSize: 13,
  thinkingStyle: ThinkingStyle.Shimmer,
};

/** A saved size not in the list (or not a number) becomes the nearest one. */
export const snapToSize = (
  value: unknown,
  sizes: readonly number[],
  fallback: number
): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return sizes.reduce((best, size) =>
    Math.abs(size - value) < Math.abs(best - value) ? size : best
  );
};

const normalizeChatUiConfigs = (
  value: unknown,
  fallback: ChatUiConfigs
): ChatUiConfigs => {
  const merged = normalizeObject(value, fallback);
  return {
    ...merged,
    fontSize: snapToSize(merged.fontSize, CHAT_FONT_SIZES, fallback.fontSize),
    codeFontSize: snapToSize(
      merged.codeFontSize,
      CHAT_CODE_FONT_SIZES,
      fallback.codeFontSize
    ),
    thinkingStyle: Object.values(ThinkingStyle).includes(merged.thinkingStyle)
      ? merged.thinkingStyle
      : fallback.thinkingStyle,
  };
};

const DEFAULT_TABLE_APPEARANCE_CONFIGS = {
  fontSize: 12,
  rowHeight: 25,
  cellSpacing: 2.8,
  nullOrderPreference: NullOrderPreference.Unset,
  accentColorLight: '#2196F3',
  accentColorDark: '#2196F3',
  headerFontSize: 12,
  headerFontWeight: 700,
  headerBackgroundColorLight: '',
  headerBackgroundColorDark: '',
};

// ── Pure helpers (private) ────────────────────────────────────────────────────

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const normalizeNumberArray = (value: unknown, fallback: number[]): number[] => {
  if (!Array.isArray(value)) return [...fallback];
  const normalized = value
    .map(item =>
      typeof item === 'number' && Number.isFinite(item) ? item : null
    )
    .filter((item): item is number => item !== null);
  return normalized.length === fallback.length ? normalized : [...fallback];
};

const normalizeFlexibleNumberArray = (value: unknown): number[] => {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is number => typeof item === 'number' && Number.isFinite(item)
  );
};

const normalizeTuple = (
  value: unknown,
  fallback: [number, number]
): [number, number] => {
  const normalized = normalizeNumberArray(value, fallback);
  return [normalized[0]!, normalized[1]!];
};

function normalizeObject<T extends object>(value: unknown, fallback: T): T {
  if (!isRecord(value)) return clone(fallback);
  return { ...clone(fallback), ...(value as object) } as T;
}

const MCP_CONNECTION_ACCESS_VALUES = Object.values(McpConnectionAccess);

const normalizeAccessMap = (
  value: unknown
): Record<string, McpConnectionAccess> =>
  Object.fromEntries(
    Object.entries(isRecord(value) ? value : {}).filter(([, mode]) =>
      MCP_CONNECTION_ACCESS_VALUES.includes(mode as McpConnectionAccess)
    )
  ) as Record<string, McpConnectionAccess>;

/** Returns null for records that are not a usable session. */
export const normalizeMcpSession = (value: unknown): McpSession | null => {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || typeof value.token !== 'string') {
    return null;
  }

  return {
    id: value.id,
    name: typeof value.name === 'string' ? value.name : 'MCP session',
    token: value.token,
    requireToken: value.requireToken !== false,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
    updatedAt:
      typeof value.updatedAt === 'string' ? value.updatedAt : undefined,
    workspaceAccess: normalizeAccessMap(value.workspaceAccess),
    connectionAccess: normalizeAccessMap(value.connectionAccess),
  };
};

export const normalizeMcpServerConfigs = (value: unknown): McpServerConfigs => {
  const source = isRecord(value) ? value : {};

  return { enabled: source.enabled === true };
};

/** Effective access of one connection for a session. */
export const resolveMcpConnectionAccess = (
  session: Pick<McpSession, 'workspaceAccess' | 'connectionAccess'>,
  connection: { id: string; workspaceId: string }
): McpConnectionAccess =>
  session.connectionAccess[connection.id] ??
  session.workspaceAccess[connection.workspaceId] ??
  McpConnectionAccess.Off;

// ── Agent message sanitisation helpers (private) ──────────────────────────────

type AnyMessage = Record<string, unknown>;
type AnyMessagePart = Record<string, unknown>;

const STABLE_TOOL_PART_STATES = new Set([
  'approval-requested',
  'output-available',
  'output-error',
]);

const isToolPart = (part: AnyMessagePart) =>
  typeof part.type === 'string' && (part.type as string).startsWith('tool-');

const isIncompleteToolPart = (part: AnyMessagePart) => {
  if (!isToolPart(part)) return false;
  const partState = 'state' in part ? String(part.state || '') : '';
  return !STABLE_TOOL_PART_STATES.has(partState);
};

const sanitizeDbAgentMessages = (messages: AnyMessage[]): AnyMessage[] => {
  const sanitizedMessages: AnyMessage[] = [];
  let shouldDropRemainingMessages = false;

  for (const message of messages) {
    if (shouldDropRemainingMessages) break;

    if (message.role !== 'assistant' || !Array.isArray(message.parts)) {
      sanitizedMessages.push(message);
      continue;
    }

    const stableParts: AnyMessagePart[] = [];
    for (const part of message.parts as AnyMessagePart[]) {
      if (isIncompleteToolPart(part)) {
        shouldDropRemainingMessages = true;
        break;
      }
      stableParts.push(part);
    }

    if (stableParts.length > 0) {
      sanitizedMessages.push({ ...message, parts: stableParts });
    }
  }

  return sanitizedMessages;
};

const hasIncompleteDbAgentMessages = (messages: AnyMessage[]) => {
  const sanitized = sanitizeDbAgentMessages(messages);
  return JSON.stringify(sanitized) !== JSON.stringify(messages);
};

const getLastPreview = (messages: AnyMessage[]): string => {
  const lastText = [...messages]
    .reverse()
    .flatMap(message =>
      (Array.isArray(message.parts) ? (message.parts as AnyMessagePart[]) : [])
        .filter(
          (part): part is AnyMessagePart & { text: string } =>
            part.type === 'text' && typeof part.text === 'string'
        )
        .map(part => part.text)
    )
    .find(Boolean);

  return (lastText || '').replace(/\s+/g, ' ').trim();
};

const sanitizeHistorySession = (
  history: AgentHistorySession
): AgentHistorySession => {
  const msgs = history.messages as AnyMessage[];
  const sanitizedMessages = sanitizeDbAgentMessages(msgs);

  if (!hasIncompleteDbAgentMessages(msgs)) {
    return clone(history);
  }

  return {
    ...clone(history),
    preview: getLastPreview(sanitizedMessages).slice(0, 140),
    messages: clone(sanitizedMessages) as AgentHistorySession['messages'],
  };
};

// ── Exported factory + normalize functions ────────────────────────────────────

export const createDefaultAppConfigState = (): AppConfigPersistedState => ({
  id: APP_CONFIG_PERSIST_ID,
  layoutSize: [...DEFAULT_APP_LAYOUT_SIZE],
  historyLayoutSize: [...DEFAULT_APP_LAYOUT_SIZE],
  bodySize: [...DEFAULT_BODY_LAYOUT_SIZE],
  historyBodySize: [...DEFAULT_BODY_LAYOUT_SIZE],
  codeEditorLayout: RawQueryEditorLayout.vertical,
  editorLayoutSizes: [...DEFAULT_EDITOR_LAYOUT_SIZES],
  editorLayoutInnerVariableSizes: [...DEFAULT_EDITOR_INNER_VARIABLE_SIZES],
  codeEditorConfigs: {
    fontSize: DEFAULT_EDITOR_CONFIG.fontSize,
    showMiniMap: DEFAULT_EDITOR_CONFIG.showMiniMap,
    theme: DEFAULT_EDITOR_CONFIG.theme,
    indentation: DEFAULT_EDITOR_CONFIG.indentation,
  },
  chatUiConfigs: {
    fontSize: DEFAULT_CHAT_UI_CONFIG.fontSize,
    codeFontSize: DEFAULT_CHAT_UI_CONFIG.codeFontSize,
    thinkingStyle: DEFAULT_CHAT_UI_CONFIG.thinkingStyle,
  },
  aiProviders: [],
  aiSelection: null,
  aiLocalTools: createDefaultAiLocalToolsConfigs(),
  aiReasoningEffort: AiReasoningEffort.Auto,
  quickQuerySafeModeEnabled: false,
  autoDownloadUpdates: true,
  confirmBeforeQuit: true,
  spaceDisplay: SpaceDisplay.Default,
  erdLayoutAlgorithm: ErdLayoutAlgorithm.Default,
  tableAppearanceConfigs: { ...DEFAULT_TABLE_APPEARANCE_CONFIGS },
  customLayouts: [],
  activeCustomLayoutId: null,
  customLayoutSizes: {},
  mcpServerConfigs: { enabled: false },
  settingsNavigation: {
    activeNav: 'Appearance',
    subTabs: {},
  },
});

const normalizeSettingsNavigationState = (
  value: unknown,
  fallback: SettingsNavigationState
): SettingsNavigationState => {
  if (!isRecord(value)) {
    return {
      activeNav: fallback.activeNav,
      subTabs: { ...fallback.subTabs },
    };
  }

  const activeNav =
    typeof value.activeNav === 'string' && value.activeNav.trim().length > 0
      ? value.activeNav
      : fallback.activeNav;

  const subTabs: Record<string, string> = {};
  if (isRecord(value.subTabs)) {
    for (const [key, entry] of Object.entries(value.subTabs)) {
      if (
        key.trim().length > 0 &&
        typeof entry === 'string' &&
        entry.trim().length > 0
      ) {
        subTabs[key] = entry;
      }
    }
  }

  return {
    activeNav,
    subTabs,
  };
};

export const normalizeAppConfigState = (
  value: unknown
): AppConfigPersistedState => {
  const fallback = createDefaultAppConfigState();
  const source = isRecord(value) ? value : {};

  const layout = Object.values(RawQueryEditorLayout).includes(
    source.codeEditorLayout as RawQueryEditorLayout
  )
    ? (source.codeEditorLayout as RawQueryEditorLayout)
    : fallback.codeEditorLayout;

  // Pre-registry configs only carry `agentApiKeyConfigs`: migrate them once.
  const legacyAi = Array.isArray(source.aiProviders)
    ? null
    : migrateLegacyAgentConfig(source);
  const aiProviders = legacyAi
    ? legacyAi.providers
    : normalizeAiProviders(source.aiProviders);
  const aiLocalTools = normalizeAiLocalToolsConfigs(source.aiLocalTools);
  const aiSelection = resolveAiSelection(
    legacyAi ? legacyAi.selection : normalizeAiSelection(source.aiSelection),
    aiProviders,
    aiLocalTools.enabledTools
  );

  const spaceDisplay = Object.values(SpaceDisplay).includes(
    source.spaceDisplay as SpaceDisplay
  )
    ? (source.spaceDisplay as SpaceDisplay)
    : fallback.spaceDisplay;

  const erdLayoutAlgorithm = Object.values(ErdLayoutAlgorithm).includes(
    source.erdLayoutAlgorithm as ErdLayoutAlgorithm
  )
    ? (source.erdLayoutAlgorithm as ErdLayoutAlgorithm)
    : fallback.erdLayoutAlgorithm;

  const customLayoutSizes = isRecord(source.customLayoutSizes)
    ? Object.fromEntries(
        Object.entries(source.customLayoutSizes).flatMap(([key, entry]) => {
          if (!isRecord(entry)) return [];
          return [
            [
              key,
              {
                panels: normalizeFlexibleNumberArray(entry.panels),
                innerPanels: normalizeFlexibleNumberArray(entry.innerPanels),
              } satisfies CustomLayoutSizeEntry,
            ],
          ];
        })
      )
    : {};

  return {
    id:
      typeof source.id === 'string' && source.id.length > 0
        ? source.id
        : fallback.id,
    layoutSize: normalizeNumberArray(source.layoutSize, fallback.layoutSize),
    historyLayoutSize: normalizeNumberArray(
      source.historyLayoutSize,
      fallback.historyLayoutSize
    ),
    bodySize: normalizeNumberArray(source.bodySize, fallback.bodySize),
    historyBodySize: normalizeNumberArray(
      source.historyBodySize,
      fallback.historyBodySize
    ),
    codeEditorLayout: layout,
    editorLayoutSizes: normalizeTuple(
      source.editorLayoutSizes,
      fallback.editorLayoutSizes
    ),
    editorLayoutInnerVariableSizes: normalizeTuple(
      source.editorLayoutInnerVariableSizes,
      fallback.editorLayoutInnerVariableSizes
    ),
    codeEditorConfigs: normalizeObject(
      source.codeEditorConfigs,
      fallback.codeEditorConfigs
    ),
    chatUiConfigs: normalizeChatUiConfigs(
      source.chatUiConfigs,
      fallback.chatUiConfigs
    ),
    aiProviders,
    aiSelection,
    aiLocalTools,
    aiReasoningEffort: Object.values(AiReasoningEffort).includes(
      source.aiReasoningEffort as AiReasoningEffort
    )
      ? (source.aiReasoningEffort as AiReasoningEffort)
      : fallback.aiReasoningEffort,
    quickQuerySafeModeEnabled:
      typeof source.quickQuerySafeModeEnabled === 'boolean'
        ? source.quickQuerySafeModeEnabled
        : fallback.quickQuerySafeModeEnabled,
    autoDownloadUpdates:
      typeof source.autoDownloadUpdates === 'boolean'
        ? source.autoDownloadUpdates
        : fallback.autoDownloadUpdates,
    confirmBeforeQuit:
      typeof source.confirmBeforeQuit === 'boolean'
        ? source.confirmBeforeQuit
        : fallback.confirmBeforeQuit,
    spaceDisplay,
    erdLayoutAlgorithm,
    tableAppearanceConfigs: normalizeObject(
      source.tableAppearanceConfigs,
      fallback.tableAppearanceConfigs
    ),
    customLayouts: Array.isArray(source.customLayouts)
      ? clone(source.customLayouts as CustomLayoutDefinition[])
      : fallback.customLayouts,
    activeCustomLayoutId:
      typeof source.activeCustomLayoutId === 'string' ||
      source.activeCustomLayoutId === null
        ? source.activeCustomLayoutId
        : fallback.activeCustomLayoutId,
    customLayoutSizes,
    mcpServerConfigs: normalizeMcpServerConfigs(source.mcpServerConfigs),
    settingsNavigation: normalizeSettingsNavigationState(
      source.settingsNavigation,
      fallback.settingsNavigation
    ),
  };
};

export const createDefaultAgentState = (): AgentPersistedState => ({
  id: AGENT_STATE_PERSIST_ID,
  selectedNodeId: 'agent-section-history',
  draftShowReasoning: true,
  activeHistoryId: null,
  showAttachmentPanel: false,
  histories: [],
});

export const normalizeAgentState = (value: unknown): AgentPersistedState => {
  const fallback = createDefaultAgentState();
  const source = isRecord(value) ? value : {};

  return {
    id:
      typeof source.id === 'string' && source.id.length > 0
        ? source.id
        : fallback.id,
    selectedNodeId:
      typeof source.selectedNodeId === 'string'
        ? source.selectedNodeId
        : fallback.selectedNodeId,
    draftShowReasoning:
      typeof source.draftShowReasoning === 'boolean'
        ? source.draftShowReasoning
        : fallback.draftShowReasoning,
    activeHistoryId:
      typeof source.activeHistoryId === 'string' ||
      source.activeHistoryId === null
        ? source.activeHistoryId
        : fallback.activeHistoryId,
    showAttachmentPanel:
      typeof source.showAttachmentPanel === 'boolean'
        ? source.showAttachmentPanel
        : fallback.showAttachmentPanel,
    histories: Array.isArray(source.histories)
      ? (source.histories as AgentHistorySession[]).map(history =>
          sanitizeHistorySession(history)
        )
      : fallback.histories,
  };
};
