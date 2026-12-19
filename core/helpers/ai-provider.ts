import {
  AI_DEFAULT_CONTEXT_WINDOW,
  AI_MODEL_CATALOG,
  type AiModelCatalogEntry,
} from '../constants/ai-model-catalog';
import {
  AI_ENCRYPTED_KEY_PREFIX,
  getAiProviderTemplate,
} from '../constants/ai-provider-templates';
import {
  AiAgentKind,
  AiApiType,
  AiLocalToolId,
  AiModelMetadataField,
  AiModelTestStatus,
  AiProviderTemplateId,
  AiReasoningEffort,
  type AiLocalToolModel,
  type AiLocalToolsConfigs,
  type AiModelConfig,
  type AiModelMetadata,
  type AiProviderConfig,
  type AiSelection,
} from '../types/ai.types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const enumValue = <T extends string>(
  values: Record<string, T>,
  value: unknown,
  fallback: T
): T => (Object.values(values).includes(value as T) ? (value as T) : fallback);

const positiveInt = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : undefined;

const optionalBool = (value: unknown): boolean | undefined =>
  typeof value === 'boolean' ? value : undefined;

// ── Catalog (fill-only) ──────────────────────────────────────────────────────

const catalogKey = (modelId: string): string => {
  const lower = modelId.trim().toLowerCase();
  const slash = lower.lastIndexOf('/');
  return slash >= 0 ? lower.slice(slash + 1) : lower;
};

export function findModelCatalogEntry(
  modelId: string,
  catalog: AiModelCatalogEntry[] = AI_MODEL_CATALOG
): AiModelCatalogEntry | undefined {
  const key = catalogKey(modelId);

  return catalog.find(entry =>
    entry.pattern.endsWith('*')
      ? key.startsWith(entry.pattern.slice(0, -1))
      : key === entry.pattern
  );
}

const METADATA_FIELDS = Object.values(AiModelMetadataField);

/**
 * Fills metadata the model does not have from the catalog. Fields the user
 * edited, and fields already set, are never touched.
 */
export function fillModelMetadata(
  model: AiModelConfig,
  catalog: AiModelCatalogEntry[] = AI_MODEL_CATALOG
): AiModelConfig {
  const entry = findModelCatalogEntry(model.id, catalog);
  const next: AiModelConfig = { ...model };

  for (const field of METADATA_FIELDS) {
    if (next.userEdited.includes(field)) continue;
    if (next[field] !== undefined) continue;

    const value = entry?.[field];
    if (value !== undefined) {
      (next as AiModelMetadata)[field] = value as never;
    }
  }

  return next;
}

/** Context window with the default applied, for display and budgeting. */
export const resolveContextWindow = (model: AiModelConfig): number =>
  model.contextWindow ?? AI_DEFAULT_CONTEXT_WINDOW;

/** Records a user edit so the catalog stops filling that field. */
export function setModelMetadata<K extends AiModelMetadataField>(
  model: AiModelConfig,
  field: K,
  value: AiModelMetadata[K]
): AiModelConfig {
  return {
    ...model,
    [field]: value,
    userEdited: model.userEdited.includes(field)
      ? model.userEdited
      : [...model.userEdited, field],
  };
}

// ── Factories ────────────────────────────────────────────────────────────────

export function createModelConfig(
  id: string,
  overrides: Partial<AiModelConfig> = {}
): AiModelConfig {
  return fillModelMetadata({
    id: id.trim(),
    enabled: true,
    userEdited: [],
    testStatus: AiModelTestStatus.Untested,
    ...overrides,
  });
}

const createId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `provider-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function createProviderFromTemplate(
  templateId: AiProviderTemplateId,
  overrides: Partial<AiProviderConfig> = {}
): AiProviderConfig {
  const template = getAiProviderTemplate(templateId);

  return {
    id: createId(),
    templateId: template.id,
    label: template.name,
    apiType: template.apiType,
    baseUrl: template.baseUrl,
    headers: {},
    apiKey: '',
    keyManagementUrl: template.keyManagementUrl,
    enabled: true,
    models: template.defaultModelIds.map(id => createModelConfig(id)),
    ...overrides,
  };
}

/** Returns a label unique among `existing` (`OpenAI`, `OpenAI 2`, …). */
export function uniqueProviderLabel(
  base: string,
  existing: AiProviderConfig[]
): string {
  const labels = new Set(existing.map(provider => provider.label));
  if (!labels.has(base)) return base;

  let index = 2;
  while (labels.has(`${base} ${index}`)) index += 1;
  return `${base} ${index}`;
}

/**
 * Merges fetched model ids into a provider's list: keeps every existing model
 * (and its edits), appends new ids disabled so a 300-model OpenRouter list
 * does not flood the model picker.
 */
export function mergeFetchedModels(
  models: AiModelConfig[],
  fetchedIds: string[]
): AiModelConfig[] {
  const known = new Set(models.map(model => model.id));
  const added = [...new Set(fetchedIds.map(id => id.trim()).filter(Boolean))]
    .filter(id => !known.has(id))
    .map(id => createModelConfig(id, { enabled: models.length === 0 }));

  return [...models, ...added];
}

// ── API keys ─────────────────────────────────────────────────────────────────

export const isEncryptedApiKey = (value: string): boolean =>
  value.startsWith(AI_ENCRYPTED_KEY_PREFIX);

export const hasApiKey = (provider: AiProviderConfig): boolean =>
  provider.apiKey.trim().length > 0;

/** Shows `sk-…f3a9` for plain keys, a fixed mask for encrypted ones. */
export function maskApiKey(value: string): string {
  if (!value) return '';
  if (isEncryptedApiKey(value)) return '••••••••';
  const trimmed = value.trim();
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 3)}…${trimmed.slice(-4)}`;
}

// ── Selection helpers ────────────────────────────────────────────────────────

/** Providers and models that can appear in the chat model picker. */
export function listSelectableApiModels(
  providers: AiProviderConfig[]
): Array<{ provider: AiProviderConfig; model: AiModelConfig }> {
  return providers
    .filter(provider => provider.enabled && hasApiKeyOrLocal(provider))
    .flatMap(provider =>
      provider.models
        .filter(model => model.enabled)
        .map(model => ({ provider, model }))
    );
}

/** Local servers (Ollama, LM Studio) work without a key. */
export function hasApiKeyOrLocal(provider: AiProviderConfig): boolean {
  if (hasApiKey(provider)) return true;

  try {
    const { hostname } = new URL(provider.baseUrl);
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname);
  } catch {
    return false;
  }
}

/** Keeps a selection valid, or falls back to the first usable API model. */
export function resolveAiSelection(
  selection: AiSelection | null,
  providers: AiProviderConfig[],
  enabledTools: AiLocalToolId[]
): AiSelection | null {
  if (selection?.kind === AiAgentKind.Cli) {
    if (enabledTools.includes(selection.providerId as AiLocalToolId)) {
      return selection;
    }
  }

  const selectable = listSelectableApiModels(providers);

  if (selection?.kind === AiAgentKind.Api) {
    const match = selectable.find(
      entry =>
        entry.provider.id === selection.providerId &&
        entry.model.id === selection.modelId
    );
    if (match) return selection;
  }

  const first = selectable[0];
  if (first) {
    return {
      kind: AiAgentKind.Api,
      providerId: first.provider.id,
      modelId: first.model.id,
    };
  }

  const firstTool = enabledTools[0];
  return firstTool
    ? { kind: AiAgentKind.Cli, providerId: firstTool, modelId: '' }
    : null;
}

// ── Normalization (persisted state) ──────────────────────────────────────────

function normalizeModel(value: unknown): AiModelConfig | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id.trim()) {
    return null;
  }

  const userEdited = Array.isArray(value.userEdited)
    ? value.userEdited.filter((field): field is AiModelMetadataField =>
        METADATA_FIELDS.includes(field as AiModelMetadataField)
      )
    : [];

  return fillModelMetadata({
    id: value.id.trim(),
    label:
      typeof value.label === 'string' && value.label.trim()
        ? value.label
        : undefined,
    enabled: typeof value.enabled === 'boolean' ? value.enabled : true,
    userEdited,
    testStatus: enumValue(
      AiModelTestStatus,
      value.testStatus,
      AiModelTestStatus.Untested
    ),
    testMessage:
      typeof value.testMessage === 'string' ? value.testMessage : undefined,
    contextWindow: positiveInt(value.contextWindow),
    maxOutputTokens: positiveInt(value.maxOutputTokens),
    supportsImage: optionalBool(value.supportsImage),
    supportsPdf: optionalBool(value.supportsPdf),
    supportsToolCall: optionalBool(value.supportsToolCall),
    supportsReasoning: optionalBool(value.supportsReasoning),
  });
}

function normalizeHeaders(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] =>
        entry[0].trim().length > 0 && typeof entry[1] === 'string'
    )
  );
}

export function normalizeAiProvider(value: unknown): AiProviderConfig | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id) {
    return null;
  }

  const templateId = enumValue(
    AiProviderTemplateId,
    value.templateId,
    AiProviderTemplateId.Custom
  );
  const template = getAiProviderTemplate(templateId);
  const seen = new Set<string>();
  const models = (Array.isArray(value.models) ? value.models : [])
    .map(normalizeModel)
    .filter((model): model is AiModelConfig => {
      if (!model || seen.has(model.id)) return false;
      seen.add(model.id);
      return true;
    });

  return {
    id: value.id,
    templateId,
    label:
      typeof value.label === 'string' && value.label.trim()
        ? value.label
        : template.name,
    apiType: enumValue(AiApiType, value.apiType, template.apiType),
    baseUrl: typeof value.baseUrl === 'string' ? value.baseUrl.trim() : '',
    headers: normalizeHeaders(value.headers),
    apiKey: typeof value.apiKey === 'string' ? value.apiKey : '',
    keyManagementUrl:
      typeof value.keyManagementUrl === 'string'
        ? value.keyManagementUrl
        : template.keyManagementUrl,
    enabled: typeof value.enabled === 'boolean' ? value.enabled : true,
    models,
  };
}

export function normalizeAiProviders(value: unknown): AiProviderConfig[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  return value
    .map(normalizeAiProvider)
    .filter((provider): provider is AiProviderConfig => {
      if (!provider || seen.has(provider.id)) return false;
      seen.add(provider.id);
      return true;
    });
}

export function normalizeAiSelection(value: unknown): AiSelection | null {
  if (!isRecord(value)) return null;
  if (typeof value.providerId !== 'string' || !value.providerId) return null;

  return {
    kind: enumValue(AiAgentKind, value.kind, AiAgentKind.Api),
    providerId: value.providerId,
    modelId: typeof value.modelId === 'string' ? value.modelId : '',
  };
}

export const createDefaultAiLocalToolsConfigs = (): AiLocalToolsConfigs => ({
  scanConsent: false,
  onboardingSeen: false,
  enabledTools: [],
  customAcpCommand: '',
  discoveredModels: {},
  resolvedModels: {},
});

const isStringRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) &&
  Object.values(value).every(item => typeof item === 'string');

function normalizeLocalToolModels(value: unknown): AiLocalToolModel[] | null {
  if (!Array.isArray(value)) return null;
  const efforts = Object.values(AiReasoningEffort);
  const models = value.flatMap(item => {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id) return [];
    return [
      {
        id: item.id,
        label: typeof item.label === 'string' ? item.label : item.id,
        ...(Array.isArray(item.efforts)
          ? {
              efforts: item.efforts.filter(
                (effort): effort is AiReasoningEffort =>
                  efforts.includes(effort as AiReasoningEffort)
              ),
            }
          : {}),
      },
    ];
  });
  return models.length ? models : null;
}

export function normalizeAiLocalToolsConfigs(
  value: unknown
): AiLocalToolsConfigs {
  const fallback = createDefaultAiLocalToolsConfigs();
  if (!isRecord(value)) return fallback;

  const toolIds = Object.values(AiLocalToolId);

  return {
    scanConsent:
      typeof value.scanConsent === 'boolean'
        ? value.scanConsent
        : fallback.scanConsent,
    onboardingSeen:
      typeof value.onboardingSeen === 'boolean'
        ? value.onboardingSeen
        : fallback.onboardingSeen,
    enabledTools: Array.isArray(value.enabledTools)
      ? [
          ...new Set(
            value.enabledTools.filter((id): id is AiLocalToolId =>
              toolIds.includes(id as AiLocalToolId)
            )
          ),
        ]
      : fallback.enabledTools,
    customAcpCommand:
      typeof value.customAcpCommand === 'string'
        ? value.customAcpCommand
        : fallback.customAcpCommand,
    discoveredModels: isRecord(value.discoveredModels)
      ? Object.fromEntries(
          Object.entries(value.discoveredModels).flatMap(([id, models]) => {
            const normalized = normalizeLocalToolModels(models);
            return toolIds.includes(id as AiLocalToolId) && normalized
              ? [[id, normalized]]
              : [];
          })
        )
      : fallback.discoveredModels,
    resolvedModels: isStringRecord(value.resolvedModels)
      ? value.resolvedModels
      : fallback.resolvedModels,
  };
}

// ── Legacy migration ─────────────────────────────────────────────────────────

const LEGACY_PROVIDER_TEMPLATES: Record<string, AiProviderTemplateId> = {
  openai: AiProviderTemplateId.OpenAI,
  anthropic: AiProviderTemplateId.Anthropic,
  xai: AiProviderTemplateId.XAI,
  openrouter: AiProviderTemplateId.OpenRouter,
};

/**
 * Turns the pre-1.2 fixed-provider keys (`agentApiKeyConfigs`) into registry
 * providers. Google is no longer offered, so its key is dropped.
 */
export function migrateLegacyAgentConfig(source: Record<string, unknown>): {
  providers: AiProviderConfig[];
  selection: AiSelection | null;
} {
  const keys = isRecord(source.agentApiKeyConfigs)
    ? source.agentApiKeyConfigs
    : {};
  const legacyProvider =
    typeof source.agentSelectedProvider === 'string'
      ? source.agentSelectedProvider
      : '';
  const legacyModel =
    typeof source.agentSelectedModel === 'string'
      ? source.agentSelectedModel
      : '';

  let selection: AiSelection | null = null;
  const providers: AiProviderConfig[] = [];

  for (const [legacyId, templateId] of Object.entries(
    LEGACY_PROVIDER_TEMPLATES
  )) {
    const key = keys[legacyId];
    if (typeof key !== 'string' || !key.trim()) continue;

    const provider = createProviderFromTemplate(templateId, {
      apiKey: key.trim(),
    });

    if (legacyId === legacyProvider && legacyModel) {
      if (!provider.models.some(model => model.id === legacyModel)) {
        provider.models = [createModelConfig(legacyModel), ...provider.models];
      }
      selection = {
        kind: AiAgentKind.Api,
        providerId: provider.id,
        modelId: legacyModel,
      };
    }

    providers.push(provider);
  }

  return { providers, selection };
}
