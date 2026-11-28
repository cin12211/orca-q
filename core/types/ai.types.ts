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
}

/** Provider payload the client sends with a chat or test request. */
export interface AiProviderRequestConfig {
  apiType: AiApiType;
  baseUrl: string;
  headers: Record<string, string>;
  apiKey: string;
  templateId: AiProviderTemplateId;
}
