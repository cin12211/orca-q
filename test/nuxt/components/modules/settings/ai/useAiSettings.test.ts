import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAiLocalTools } from '~/components/modules/settings/hooks/useAiLocalTools';
import { useAiProviderSettings } from '~/components/modules/settings/hooks/useAiProviderSettings';
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  AiAgentKind,
  AiLocalToolAuthState,
  AiLocalToolChatSupport,
  AiLocalToolId,
  AiModelTestStatus,
  AiProviderTemplateId,
} from '~/core/types/ai.types';

const service = vi.hoisted(() => ({
  listProviderModels: vi.fn(),
  testProviderModel: vi.fn(),
  scanLocalTools: vi.fn(),
}));

vi.mock('~/components/modules/agent/services', () => ({
  agentAiService: service,
}));

describe('useAiProviderSettings', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('adds a provider from a template with a unique label', () => {
    const settings = useAiProviderSettings();
    const first = settings.addProvider(AiProviderTemplateId.Custom);
    const second = settings.addProvider(AiProviderTemplateId.Custom);

    expect(first.label).toBe('Custom');
    expect(second.label).toBe('Custom 2');
    expect(settings.providers.value).toHaveLength(2);
  });

  it('stores the key and selects the first usable model', async () => {
    const store = useAppConfigStore();
    const settings = useAiProviderSettings();
    const provider = settings.addProvider(AiProviderTemplateId.Custom);

    settings.updateProvider(provider.id, {
      baseUrl: 'https://router.example/v1',
    });
    settings.addModel(provider.id, 'gpt-6.1-sol');
    await settings.setApiKey(provider.id, ' vk-test ');

    expect(store.aiProviders[0].apiKey).toBe('vk-test');
    expect(store.aiSelection).toEqual({
      kind: AiAgentKind.Api,
      providerId: provider.id,
      modelId: 'gpt-6.1-sol',
    });
  });

  it('merges fetched models and reports the count', async () => {
    service.listProviderModels.mockResolvedValue({
      ok: true,
      models: ['gpt-6.1-sol', 'gpt-6.2-sol'],
    });
    const settings = useAiProviderSettings();
    const provider = settings.addProvider(AiProviderTemplateId.Custom);
    settings.updateProvider(provider.id, {
      baseUrl: 'https://router.example/v1',
    });

    await settings.fetchModels(provider.id);

    expect(settings.providers.value[0].models.map(m => m.id)).toEqual([
      'gpt-6.1-sol',
      'gpt-6.2-sol',
    ]);
    expect(settings.fetchMessage.value[provider.id]).toContain(
      '2 models found and added'
    );
  });

  it('records test results per model', async () => {
    service.testProviderModel
      .mockResolvedValueOnce({ ok: true, latencyMs: 420, message: 'ok' })
      .mockResolvedValueOnce({
        ok: false,
        latencyMs: 10,
        message: '401: bad key',
      });
    const settings = useAiProviderSettings();
    const provider = settings.addProvider(AiProviderTemplateId.DeepSeek);

    await settings.testModel(provider.id, 'deepseek-chat');
    await settings.testModel(provider.id, 'deepseek-reasoner');

    const [chat, reasoner] = settings.providers.value[0].models;
    expect(chat).toMatchObject({
      testStatus: AiModelTestStatus.Ok,
      testMessage: 'OK in 420 ms',
    });
    expect(reasoner).toMatchObject({
      testStatus: AiModelTestStatus.Failed,
      testMessage: '401: bad key',
    });
  });

  it('keeps metadata edits as user edits', () => {
    const settings = useAiProviderSettings();
    const provider = settings.addProvider(AiProviderTemplateId.Custom);
    settings.addModel(provider.id, 'my-model');
    settings.editModelMetadata(provider.id, 'my-model', {
      label: 'Mine',
      contextWindow: 32000,
    });

    expect(settings.providers.value[0].models[0]).toMatchObject({
      label: 'Mine',
      contextWindow: 32000,
      userEdited: ['contextWindow'],
    });
  });
});

describe('useAiLocalTools', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('turns on signed-in supported tools after the first scan', async () => {
    service.scanLocalTools.mockResolvedValue({
      scannedAt: 'now',
      platform: 'darwin',
      tools: [
        {
          id: AiLocalToolId.Codex,
          found: true,
          chatSupport: AiLocalToolChatSupport.Supported,
          auth: AiLocalToolAuthState.SignedIn,
        },
        {
          id: AiLocalToolId.ClaudeCode,
          found: true,
          chatSupport: AiLocalToolChatSupport.Supported,
          auth: AiLocalToolAuthState.SignedOut,
        },
        {
          id: AiLocalToolId.ZCode,
          found: true,
          chatSupport: AiLocalToolChatSupport.DetectOnly,
          auth: AiLocalToolAuthState.Unknown,
        },
        {
          id: AiLocalToolId.Gemini,
          found: false,
          chatSupport: AiLocalToolChatSupport.Supported,
          auth: AiLocalToolAuthState.Unknown,
        },
      ],
    });

    const store = useAppConfigStore();
    const tools = useAiLocalTools();
    await tools.runScan();

    expect(store.aiLocalTools.scanConsent).toBe(true);
    expect(store.aiLocalTools.enabledTools).toEqual([AiLocalToolId.Codex]);
    expect(useAgentStore().localToolsScan.value?.tools).toHaveLength(4);
    expect(store.aiSelection).toEqual({
      kind: AiAgentKind.Cli,
      providerId: AiLocalToolId.Codex,
      modelId: '',
    });

    tools.setToolEnabled(AiLocalToolId.Codex, false);
    expect(store.aiLocalTools.enabledTools).toEqual([]);
    expect(store.aiSelection).toBeNull();
  });
});
