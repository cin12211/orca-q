import { describe, expect, it } from 'vitest';
import {
  createModelConfig,
  createProviderFromTemplate,
  fillModelMetadata,
  findModelCatalogEntry,
  hasApiKeyOrLocal,
  maskApiKey,
  mergeFetchedModels,
  migrateLegacyAgentConfig,
  normalizeAiLocalToolsConfigs,
  normalizeAiProviders,
  resolveAiSelection,
  setModelMetadata,
  uniqueProviderLabel,
} from '~/core/helpers/ai-provider';
import { normalizeAppConfigState } from '~/core/persist/normalize';
import {
  AiAgentKind,
  AiApiType,
  AiLocalToolId,
  AiModelMetadataField,
  AiProviderTemplateId,
} from '~/core/types/ai.types';

describe('model catalog (fill-only)', () => {
  it('matches wildcard patterns and strips OpenRouter org prefixes', () => {
    expect(findModelCatalogEntry('claude-sonnet-5-5')?.pattern).toBe(
      'claude-sonnet-*'
    );
    expect(findModelCatalogEntry('anthropic/claude-opus-5-5')?.pattern).toBe(
      'claude-opus-*'
    );
    expect(findModelCatalogEntry('deepseek-chat')?.pattern).toBe(
      'deepseek-chat'
    );
    expect(findModelCatalogEntry('totally-unknown')).toBeUndefined();
  });

  it('fills missing metadata from the catalog', () => {
    const model = createModelConfig('gpt-5-mini');
    expect(model.contextWindow).toBe(400_000);
    expect(model.supportsToolCall).toBe(true);
  });

  it('never overrides a field the user edited', () => {
    const edited = setModelMetadata(
      createModelConfig('gpt-5'),
      AiModelMetadataField.ContextWindow,
      undefined
    );
    const filled = fillModelMetadata(edited);

    expect(filled.contextWindow).toBeUndefined();
    expect(filled.userEdited).toContain(AiModelMetadataField.ContextWindow);
  });

  it('keeps explicit values over catalog values', () => {
    const model = fillModelMetadata({
      ...createModelConfig('unknown-model'),
      id: 'claude-haiku-5-5',
      contextWindow: 1000,
    });
    expect(model.contextWindow).toBe(1000);
  });
});

describe('provider factories', () => {
  it('creates a provider from a template', () => {
    const provider = createProviderFromTemplate(AiProviderTemplateId.DeepSeek);

    expect(provider.apiType).toBe(AiApiType.OpenAIChatCompletions);
    expect(provider.baseUrl).toBe('https://api.deepseek.com/v1');
    expect(provider.models.map(model => model.id)).toEqual([
      'deepseek-chat',
      'deepseek-reasoner',
    ]);
  });

  it('builds unique labels', () => {
    const existing = [
      createProviderFromTemplate(AiProviderTemplateId.OpenAI),
      createProviderFromTemplate(AiProviderTemplateId.OpenAI, {
        label: 'OpenAI 2',
      }),
    ];
    expect(uniqueProviderLabel('OpenAI', existing)).toBe('OpenAI 3');
    expect(uniqueProviderLabel('Kimi', existing)).toBe('Kimi');
  });

  it('appends fetched models disabled and keeps existing edits', () => {
    const existing = [
      setModelMetadata(
        createModelConfig('a'),
        AiModelMetadataField.ContextWindow,
        42
      ),
    ];
    const merged = mergeFetchedModels(existing, ['a', 'b', 'b', ' ']);

    expect(merged.map(model => model.id)).toEqual(['a', 'b']);
    expect(merged[0].contextWindow).toBe(42);
    expect(merged[1].enabled).toBe(false);
  });

  it('enables fetched models when the provider had none', () => {
    expect(mergeFetchedModels([], ['x'])[0].enabled).toBe(true);
  });

  it('treats local servers as usable without a key', () => {
    const local = createProviderFromTemplate(AiProviderTemplateId.Custom, {
      baseUrl: 'http://localhost:11434/v1',
    });
    const remote = createProviderFromTemplate(AiProviderTemplateId.Custom, {
      baseUrl: 'https://example.com/v1',
    });
    expect(hasApiKeyOrLocal(local)).toBe(true);
    expect(hasApiKeyOrLocal(remote)).toBe(false);
  });

  it('masks keys', () => {
    expect(maskApiKey('sk-1234567890abcd')).toBe('sk-…abcd');
    expect(maskApiKey('orcaq-safe:v1:abc')).toBe('••••••••');
    expect(maskApiKey('')).toBe('');
  });
});

describe('selection', () => {
  const claude = createProviderFromTemplate(AiProviderTemplateId.Anthropic, {
    id: 'claude',
    apiKey: 'k',
  });

  it('keeps a valid API selection', () => {
    const selection = {
      kind: AiAgentKind.Api,
      providerId: 'claude',
      modelId: claude.models[1].id,
    };
    expect(resolveAiSelection(selection, [claude], [])).toEqual(selection);
  });

  it('falls back to the first usable model', () => {
    expect(
      resolveAiSelection(
        { kind: AiAgentKind.Api, providerId: 'gone', modelId: 'x' },
        [claude],
        []
      )
    ).toEqual({
      kind: AiAgentKind.Api,
      providerId: 'claude',
      modelId: claude.models[0].id,
    });
  });

  it('keeps an enabled CLI agent and drops a disabled one', () => {
    const cli = {
      kind: AiAgentKind.Cli,
      providerId: AiLocalToolId.ClaudeCode,
      modelId: '',
    };
    expect(resolveAiSelection(cli, [], [AiLocalToolId.ClaudeCode])).toEqual(
      cli
    );
    expect(resolveAiSelection(cli, [], [])).toBeNull();
  });
});

describe('normalization and legacy migration', () => {
  it('drops invalid providers and duplicate models', () => {
    const providers = normalizeAiProviders([
      { id: 'p1', templateId: 'kimi', models: [{ id: 'm' }, { id: 'm' }] },
      { id: '' },
      'nope',
    ]);

    expect(providers).toHaveLength(1);
    expect(providers[0].label).toBe('Kimi');
    expect(providers[0].models).toHaveLength(1);
  });

  it('normalizes local tool configs', () => {
    expect(
      normalizeAiLocalToolsConfigs({
        scanConsent: true,
        enabledTools: ['codex', 'codex', 'bogus'],
      })
    ).toEqual({
      scanConsent: true,
      onboardingSeen: false,
      enabledTools: [AiLocalToolId.Codex],
      customAcpCommand: '',
      discoveredModels: {},
      resolvedModels: {},
    });
  });

  it('keeps scanned CLI models and resolved aliases', () => {
    const configs = normalizeAiLocalToolsConfigs({
      discoveredModels: {
        codex: [
          { id: 'gpt-x', label: 'GPT X', efforts: ['low', 'bogus'] },
          { label: 'no id' },
        ],
        bogus: [{ id: 'a', label: 'A' }],
      },
      resolvedModels: { 'claude-code:sonnet': 'claude-sonnet-x' },
    });

    expect(configs.discoveredModels).toEqual({
      [AiLocalToolId.Codex]: [
        { id: 'gpt-x', label: 'GPT X', efforts: ['low'] },
      ],
    });
    expect(configs.resolvedModels).toEqual({
      'claude-code:sonnet': 'claude-sonnet-x',
    });
  });

  it('migrates legacy keys and drops Google', () => {
    const { providers, selection } = migrateLegacyAgentConfig({
      agentApiKeyConfigs: {
        openai: 'sk-openai',
        google: 'g-key',
        anthropic: '',
        openrouter: 'or-key',
      },
      agentSelectedProvider: 'openai',
      agentSelectedModel: 'gpt-4o',
    });

    expect(providers.map(provider => provider.templateId)).toEqual([
      AiProviderTemplateId.OpenAI,
      AiProviderTemplateId.OpenRouter,
    ]);
    expect(providers[0].apiKey).toBe('sk-openai');
    expect(providers[0].models[0].id).toBe('gpt-4o');
    expect(selection).toEqual({
      kind: AiAgentKind.Api,
      providerId: providers[0].id,
      modelId: 'gpt-4o',
    });
  });

  it('normalizeAppConfigState migrates once and keeps registry data after', () => {
    const migrated = normalizeAppConfigState({
      agentApiKeyConfigs: { anthropic: 'sk-ant' },
      agentSelectedProvider: 'google',
      agentSelectedModel: 'gemini-2.5-flash',
    });

    expect(migrated.aiProviders).toHaveLength(1);
    expect(migrated.aiSelection?.providerId).toBe(migrated.aiProviders[0].id);
    expect('agentApiKeyConfigs' in migrated).toBe(false);

    const again = normalizeAppConfigState({
      ...migrated,
      agentApiKeyConfigs: { openai: 'ignored' },
    });
    expect(again.aiProviders).toEqual(migrated.aiProviders);
  });

  it('defaults to an empty registry', () => {
    const state = normalizeAppConfigState({});
    expect(state.aiProviders).toEqual([]);
    expect(state.aiSelection).toBeNull();
    expect(state.aiLocalTools.scanConsent).toBe(false);
  });
});
