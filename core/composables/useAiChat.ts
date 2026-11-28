import { Chat } from '@ai-sdk/vue';
import { DefaultChatTransport, type ChatInit, type UIMessage } from 'ai';
import { hasApiKeyOrLocal } from '~/core/helpers/ai-provider';
import { revealApiKey } from '~/core/helpers/ai-secret';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  AiAgentKind,
  type AiProviderRequestConfig,
  type AiSelection,
} from '~/core/types/ai.types';

type ChatTransportBody = object | (() => object | undefined) | undefined;

interface UseAiChatOptions<UI_MESSAGE extends UIMessage = UIMessage> {
  api?: string;
  body?: ChatTransportBody;
  sendAutomaticallyWhen?: ChatInit<UI_MESSAGE>['sendAutomaticallyWhen'];
}

const resolveTransportBody = (body: ChatTransportBody) => {
  if (!body) return undefined;
  return typeof body === 'function' ? body() : body;
};

/**
 * Chat over the AI SDK UI stream. The provider/model pick is local to this
 * chat and starts from the global selection in Settings > AI.
 */
export function useAiChat<UI_MESSAGE extends UIMessage = UIMessage>(
  options?: UseAiChatOptions<UI_MESSAGE>
) {
  const appConfigStore = useAppConfigStore();
  const resolvedOptions: UseAiChatOptions<UI_MESSAGE> = options ?? {};

  const selectedKind = ref<AiAgentKind>(
    appConfigStore.aiSelection?.kind ?? AiAgentKind.Api
  );
  const selectedProvider = ref<string>(
    appConfigStore.aiSelection?.providerId ?? ''
  );
  const selectedModel = ref<string>(appConfigStore.aiSelection?.modelId ?? '');

  const currentProvider = computed(() =>
    appConfigStore.aiProviders.find(
      provider => provider.id === selectedProvider.value
    )
  );

  const models = computed(() =>
    (currentProvider.value?.models ?? []).filter(model => model.enabled)
  );

  const selection = computed<AiSelection>(() => ({
    kind: selectedKind.value,
    providerId: selectedProvider.value,
    modelId: selectedModel.value,
  }));

  /** Ready to send: an API provider with a key (or a local server), or a CLI. */
  const hasApiKey = computed(() => {
    if (selectedKind.value === AiAgentKind.Cli) {
      return Boolean(selectedProvider.value);
    }
    return Boolean(
      currentProvider.value &&
        selectedModel.value &&
        hasApiKeyOrLocal(currentProvider.value)
    );
  });

  const buildProviderConfig =
    async (): Promise<AiProviderRequestConfig | null> => {
      const provider = currentProvider.value;
      if (!provider || selectedKind.value !== AiAgentKind.Api) return null;

      return {
        apiType: provider.apiType,
        baseUrl: provider.baseUrl,
        headers: provider.headers,
        apiKey: await revealApiKey(provider.apiKey),
        templateId: provider.templateId,
      };
    };

  const chat = new Chat<UI_MESSAGE>({
    transport: new DefaultChatTransport({
      api: resolvedOptions.api ?? '',
      body: async () => ({
        ...resolveTransportBody(resolvedOptions.body),
        selection: selection.value,
        provider: await buildProviderConfig(),
      }),
    }),
    sendAutomaticallyWhen: resolvedOptions.sendAutomaticallyWhen,
  });

  const messages = computed(() => chat.messages);
  const isLoading = computed(
    () => chat.status !== 'ready' && chat.status !== 'error'
  );
  const error = computed(() => chat.error?.message ?? null);

  // Keep the model valid when the provider changes.
  watch(selectedProvider, () => {
    if (selectedKind.value !== AiAgentKind.Api) return;
    if (!models.value.some(model => model.id === selectedModel.value)) {
      selectedModel.value = models.value[0]?.id ?? '';
    }
  });

  const sendMessage = async (text: string) => {
    if (!text.trim() || !hasApiKey.value || isLoading.value) return;
    await chat.sendMessage({ text });
  };

  const clearChat = () => {
    chat.messages.splice(0, chat.messages.length);
  };

  return {
    chat,
    selectedKind,
    selectedProvider,
    selectedModel,
    selection,
    isLoading,
    error,
    messages,
    hasApiKey,
    currentProvider,
    models,
    sendMessage,
    clearChat,
    addToolApprovalResponse: chat.addToolApprovalResponse,
    stopStream: chat.stop,
    clearError: chat.clearError,
  };
}
