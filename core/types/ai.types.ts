/**
 * AI provider registry shared by the client (settings, chat) and the server
 * (model factory, Mastra agent). Modelled on ZCode's provider config: a
 * provider is an API type + base URL + headers + key + an ordered model list
 * with per-model metadata.
 */

export enum AiApiType {
  OpenAIChatCompletions = 'openai-chat-completions',
  OpenAIResponses = 'openai-responses',
  AnthropicMessages = 'anthropic-messages',
}

export enum AiProviderTemplateId {
  Custom = 'custom',
  OpenAI = 'openai',
  Anthropic = 'anthropic',
  XAI = 'xai',
  OpenRouter = 'openrouter',
  DeepSeek = 'deepseek',
  Kimi = 'kimi',
}

/** Metadata fields the catalog may fill and the user may override. */
export enum AiModelMetadataField {
  ContextWindow = 'contextWindow',
  MaxOutputTokens = 'maxOutputTokens',
  SupportsImage = 'supportsImage',
  SupportsPdf = 'supportsPdf',
  SupportsToolCall = 'supportsToolCall',
  SupportsReasoning = 'supportsReasoning',
}

export interface AiModelMetadata {
  contextWindow?: number;
  maxOutputTokens?: number;
  supportsImage?: boolean;
  supportsPdf?: boolean;
  supportsToolCall?: boolean;
  supportsReasoning?: boolean;
}

export enum AiModelTestStatus {
  Untested = 'untested',
  Ok = 'ok',
  Failed = 'failed',
}

export interface AiModelConfig extends AiModelMetadata {
  id: string;
  label?: string;
  enabled: boolean;
  /** Metadata fields the user edited: the catalog never overwrites them. */
  userEdited: AiModelMetadataField[];
  testStatus: AiModelTestStatus;
  testMessage?: string;
}

export interface AiProviderConfig {
  id: string;
  templateId: AiProviderTemplateId;
  label: string;
  apiType: AiApiType;
  baseUrl: string;
  headers: Record<string, string>;
  /**
   * Plain key on NPX, or a `safeStorage` ciphertext (see
   * `AI_ENCRYPTED_KEY_PREFIX`) on desktop. Never sent to the server encrypted.
   */
  apiKey: string;
  keyManagementUrl?: string;
  enabled: boolean;
  models: AiModelConfig[];
}

export enum AiAgentKind {
  /** An API provider from the registry, run by the Mastra agent. */
  Api = 'api',
  /** A locally installed agent CLI (Claude Code, Codex, ACP agents). */
  Cli = 'cli',
}

/** How hard the model thinks before answering. `auto` sends nothing. */
export enum AiReasoningEffort {
  Auto = 'auto',
  Off = 'off',
  Low = 'low',
  Medium = 'medium',
  High = 'high',
}

export interface AiSelection {
  kind: AiAgentKind;
  /** Provider id for `api`, local tool id for `cli`. */
  providerId: string;
  modelId: string;
}

export enum AiLocalToolId {
  ClaudeCode = 'claude-code',
  Codex = 'codex',
  Gemini = 'gemini',
  Antigravity = 'antigravity',
  OpenCode = 'opencode',
  ZCode = 'zcode',
}

export interface AiLocalToolsConfigs {
  /** The user agreed to let OrcaQ look for AI tools on this machine. */
  scanConsent: boolean;
  /** The AI onboarding step was shown (finished or skipped). */
  onboardingSeen: boolean;
  /** Tools the user turned on as chat agents. */
  enabledTools: AiLocalToolId[];
  /** Custom ACP command (`my-agent acp`), empty when unused. */
  customAcpCommand: string;
  /** Models the last scan read from each CLI, when it can list them. */
  discoveredModels: Partial<Record<AiLocalToolId, AiLocalToolModel[]>>;
  /**
   * The real model a CLI answered with, keyed `toolId:modelId`, so aliases
   * such as `sonnet` or `default` can show their version.
   */
  resolvedModels: Record<string, string>;
}

/** A model choice for a local CLI agent. */
export interface AiLocalToolModel {
  id: string;
  label: string;
  /** Effort levels the model accepts; absent when the CLI does not say. */
  efforts?: AiReasoningEffort[];
  /**
   * Model an alias points to today, shown before a chat has run. What the
   * CLI reports in a chat replaces it.
   */
  resolvesTo?: string;
}

/** Provider payload the client sends with a chat or test request. */
export interface AiProviderRequestConfig {
  apiType: AiApiType;
  baseUrl: string;
  headers: Record<string, string>;
  apiKey: string;
  templateId: AiProviderTemplateId;
}

export enum AiLocalToolChatSupport {
  /** OrcaQ can run chats on it. */
  Supported = 'supported',
  /** Found, but OrcaQ cannot drive it yet (shown for transparency). */
  DetectOnly = 'detect-only',
}

export enum AiLocalToolAuthState {
  SignedIn = 'signed-in',
  SignedOut = 'signed-out',
  Unknown = 'unknown',
}

/** A file or folder the scan looked for. Contents are never read. */
export interface AiLocalToolCheckedPath {
  path: string;
  exists: boolean;
}

export interface AiLocalToolScanResult {
  id: AiLocalToolId;
  label: string;
  icon: string;
  found: boolean;
  binaryPath?: string;
  appPath?: string;
  version?: string;
  auth: AiLocalToolAuthState;
  /** How the sign-in state was learned, e.g. `claude auth status --json`. */
  authSource?: string;
  chatSupport: AiLocalToolChatSupport;
  /** Model choices for the picker; `default` uses the CLI's own setting. */
  models: AiLocalToolModel[];
  checkedPaths: AiLocalToolCheckedPath[];
  /** Commands the scan ran, for the "what was read" list. */
  commandsRun: string[];
  note?: string;
}

export interface AiLocalToolsScanResponse {
  scannedAt: string;
  platform: string;
  tools: AiLocalToolScanResult[];
}

/** Defaults a project gives the chats started in it. */
export interface AiProjectSettings {
  /** Model the project's new chats start on. */
  selection?: AiSelection;
  reasoningEffort?: AiReasoningEffort;
  /** Connection the project's new chats open on. */
  connectionId?: string;
}

/** A group of chat threads in one workspace, with its own instructions. */
export interface AiProject {
  id: string;
  workspaceId: string;
  name: string;
  /** Iconify name, e.g. `hugeicons:folder-01`. */
  icon: string;
  /** Added to the agent's system prompt in every thread of the project. */
  instructions: string;
  settings: AiProjectSettings;
  createdAt: string;
  updatedAt: string;
}

export interface AiProjectInput {
  name?: string;
  icon?: string;
  instructions?: string;
  settings?: AiProjectSettings;
}

/** Longest project instructions the server accepts. */
export const AI_PROJECT_INSTRUCTIONS_MAX = 32_768;

/** Longest memory (workspace or project) the agent and the editors can save. */
export const AI_MEMORY_MAX = 16_384;

/** Whose memory: the whole workspace, or one chat project. */
export type AiMemoryScope = 'workspace' | 'project';

/** Notes the agent keeps across chats (Mastra resource working memory). */
export interface AiMemory {
  scope: AiMemoryScope;
  /** Workspace id, or project id for a project's memory. */
  ownerId: string;
  /** Markdown; empty when nothing is remembered yet. */
  content: string;
  updatedAt: string | null;
}

/** Skill names: lowercase letters, digits and hyphens (Agent Skills spec). */
export const AI_SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const AI_SKILL_NAME_MAX = 64;
export const AI_SKILL_DESCRIPTION_MAX = 1024;
export const AI_SKILL_INSTRUCTIONS_MAX = 32_768;

/**
 * A skill the agent can load: when to use it (description) and how
 * (instructions). Skills are shared by every workspace.
 */
export interface AiSkill {
  id: string;
  name: string;
  description: string;
  instructions: string;
  enabled: boolean;
  /** Key of the OrcaQ skill it started from; null for the user's own. */
  builtin: string | null;
  /** Whether a built-in skill differs from OrcaQ's text. */
  edited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiSkillInput {
  name?: string;
  description?: string;
  instructions?: string;
  enabled?: boolean;
}
