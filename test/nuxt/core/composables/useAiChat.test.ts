import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAiChat } from '~/core/composables/useAiChat';
import { createProviderFromTemplate } from '~/core/helpers/ai-provider';
import {
  AiAgentKind,
  AiProviderTemplateId,
  type AiProviderConfig,
  type AiSelection,
} from '~/core/types/ai.types';

const {
  sendMessageMock,
  addToolApprovalResponseMock,
  stopMock,
  clearErrorMock,
  latestChat,
  chatSeed,
  storeSeed,
} = vi.hoisted(() => ({
  sendMessageMock: vi.fn(),
  addToolApprovalResponseMock: vi.fn(),
  stopMock: vi.fn(),
  clearErrorMock: vi.fn(),
  latestChat: { instance: null as any },
  chatSeed: {
    status: 'ready' as 'ready' | 'streaming' | 'error',
    error: null as null | { message: string },
    messages: [] as Array<{ text: string }>,
  },
  storeSeed: {
    aiProviders: [] as AiProviderConfig[],
    aiSelection: null as AiSelection | null,
  },
}));

const seedProviders = () => {
  const claude = createProviderFromTemplate(AiProviderTemplateId.Anthropic, {
    id: 'claude',
    apiKey: 'claude-key',
  });
  const openai = createProviderFromTemplate(AiProviderTemplateId.OpenAI, {
    id: 'openai',
  });
  storeSeed.aiProviders = [claude, openai];
  storeSeed.aiSelection = {
    kind: AiAgentKind.Api,
    providerId: 'claude',
    modelId: claude.models[0].id,
  };
};

vi.mock('ai', () => ({
  DefaultChatTransport: vi.fn().mockImplementation(function (
    this: any,
    options: any
  ) {
    Object.assign(this, options);
  }),
}));

vi.mock('@ai-sdk/vue', () => ({
  Chat: class ChatMock {
    messages = [...chatSeed.messages];
    status = chatSeed.status;
    error = chatSeed.error;
    transport: any;
    sendAutomaticallyWhen: any;

    constructor(options: any) {
      this.transport = options.transport;
      this.sendAutomaticallyWhen = options.sendAutomaticallyWhen;
      latestChat.instance = this;
    }

    sendMessage(payload: { text: string }) {
      sendMessageMock(payload);
    }

    addToolApprovalResponse(payload: { id: string; approved: boolean }) {
      addToolApprovalResponseMock(payload);
    }

    stop() {
      stopMock();
    }

    clearError() {
      clearErrorMock();
    }
  },
}));

vi.mock('~/core/stores/appConfigStore', () => ({
  useAppConfigStore: vi.fn(() => storeSeed),
}));

describe('useAiChat', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    chatSeed.status = 'ready';
    chatSeed.error = null;
    chatSeed.messages = [];

    seedProviders();
  });

  it('initializes selected provider from store', () => {
    const { selectedProvider } = useAiChat();
    expect(selectedProvider.value).toBe('claude');
  });

  it('initializes selected model from store', () => {
    const { selectedModel } = useAiChat();
    expect(selectedModel.value).toBe(storeSeed.aiSelection?.modelId);
  });

  it('derives current provider config from selected provider', () => {
    const { currentProvider } = useAiChat();
    expect(currentProvider.value?.id).toBe('claude');
    expect(currentProvider.value?.label).toBe('Claude');
  });

  it('exposes models for selected provider', () => {
    const { models } = useAiChat();
    expect(models.value.length).toBeGreaterThan(0);
    expect(models.value[0]).toHaveProperty('id');
  });

  it('reports hasApiKey true when provider key exists', () => {
    const { hasApiKey } = useAiChat();
    expect(hasApiKey.value).toBe(true);
  });

  it('reports hasApiKey false when switching to provider without key', async () => {
    const { selectedProvider, hasApiKey } = useAiChat();

    selectedProvider.value = 'openai';
    await nextTick();

    expect(hasApiKey.value).toBe(false);
  });

  it('sendMessage sends when text exists, key exists, and status is ready', () => {
    const { sendMessage } = useAiChat();

    sendMessage('Explain this query');

    expect(sendMessageMock).toHaveBeenCalledWith({
      text: 'Explain this query',
    });
  });

  it('sendMessage ignores blank message', () => {
    const { sendMessage } = useAiChat();

    sendMessage('   ');

    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it('sendMessage ignores when api key is missing', async () => {
    const { selectedProvider, sendMessage } = useAiChat();
    selectedProvider.value = 'openai';
    await nextTick();

    sendMessage('Run query');

    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it('sendMessage ignores when chat is loading', () => {
    chatSeed.status = 'streaming';
    const { sendMessage } = useAiChat();

    sendMessage('Run query');

    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it('resets invalid selected model when provider changes', async () => {
    const { selectedProvider, selectedModel } = useAiChat();

    selectedModel.value = 'non-existing-model';
    selectedProvider.value = 'openai';
    await nextTick();

    expect(selectedModel.value).toBe(storeSeed.aiProviders[1].models[0].id);
  });

  it('clears chat messages', () => {
    chatSeed.messages = [{ text: 'first' }, { text: 'second' }];
    const { messages, clearChat } = useAiChat();

    expect(messages.value.length).toBe(2);

    clearChat();

    expect(messages.value.length).toBe(0);
    expect(latestChat.instance.messages.length).toBe(0);
  });

  it('supports custom api routes and request body', async () => {
    const body = vi.fn(() => ({
      dbConnectionString: 'postgres://localhost/db',
    }));

    useAiChat({
      api: '/api/ai/agent',
      body,
    });

    expect(latestChat.instance.transport.api).toBe('/api/ai/agent');
    expect(await latestChat.instance.transport.body()).toEqual({
      dbConnectionString: 'postgres://localhost/db',
      selection: storeSeed.aiSelection,
      provider: {
        apiType: storeSeed.aiProviders[0].apiType,
        baseUrl: storeSeed.aiProviders[0].baseUrl,
        headers: {},
        apiKey: 'claude-key',
        templateId: AiProviderTemplateId.Anthropic,
      },
    });
    expect(body).toHaveBeenCalledTimes(1);
  });

  it('exposes tool approval response helper', () => {
    const { addToolApprovalResponse } = useAiChat();

    addToolApprovalResponse({
      id: 'approval-1',
      approved: true,
    });

    expect(addToolApprovalResponseMock).toHaveBeenCalledWith({
      id: 'approval-1',
      approved: true,
    });
  });
});
