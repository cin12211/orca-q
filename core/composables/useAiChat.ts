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
  /** The server keeps history (Mastra memory): send only the newest message. */
  sendLastMessageOnly?: boolean;
  /** Data parts as they stream, transient ones included. */
  onData?: ChatInit<UI_MESSAGE>['onData'];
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

  const transport = new DefaultChatTransport<UI_MESSAGE>({
    api: resolvedOptions.api ?? '',
    body: async () => ({
      ...resolveTransportBody(resolvedOptions.body),
      selection: selection.value,
      provider: await buildProviderConfig(),
    }),
    ...(resolvedOptions.sendLastMessageOnly
      ? {
          prepareSendMessagesRequest: ({ id, messages, body }) => ({
            body: { ...body, id, messages: messages.slice(-1) },
          }),
        }
      : {}),
  });

  const createChat = (id?: string, initialMessages: UI_MESSAGE[] = []) =>
    new Chat<UI_MESSAGE>({
      ...(id ? { id } : {}),
      messages: initialMessages,
      transport,
      sendAutomaticallyWhen: resolvedOptions.sendAutomaticallyWhen,
      onData: resolvedOptions.onData,
    });

  const chatRef = shallowRef(createChat());

  /** Switches to another thread (memory id) with its stored messages. */
  const resetChat = (id: string, initialMessages: UI_MESSAGE[] = []) => {
    void chatRef.value.stop();
    chatRef.value = createChat(id, initialMessages);
  };

  const messages = computed(() => chatRef.value.messages);
  const status = computed(() => chatRef.value.status);
  const isLoading = computed(
    () => chatRef.value.status !== 'ready' && chatRef.value.status !== 'error'
  );
  const error = computed(() => chatRef.value.error?.message ?? null);

  // Keep the model valid when the provider changes.
  watch(selectedProvider, () => {
    if (selectedKind.value !== AiAgentKind.Api) return;
    if (!models.value.some(model => model.id === selectedModel.value)) {
      selectedModel.value = models.value[0]?.id ?? '';
    }
  });

  const sendMessage = async (text: string) => {
    if (!text.trim() || !hasApiKey.value || isLoading.value) return;
    await chatRef.value.sendMessage({ text });
  };

  const clearChat = () => {
    chatRef.value.messages.splice(0, chatRef.value.messages.length);
  };

  return {
    chat: chatRef,
    resetChat,
    status,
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
    addToolApprovalResponse: (
      ...args: Parameters<Chat<UI_MESSAGE>['addToolApprovalResponse']>
    ) => chatRef.value.addToolApprovalResponse(...args),
    stopStream: () => chatRef.value.stop(),
    clearError: () => chatRef.value.clearError(),
  };
}
