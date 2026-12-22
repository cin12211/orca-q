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
  /** A thread left running in the background finished its answer. */
  onBackgroundFinish?: (threadId: string) => void;
}

type ChatStatus = Chat<UIMessage>['status'];

const isBusyStatus = (status: ChatStatus) =>
  status === 'submitted' || status === 'streaming';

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
  /**
   * Threads still answering after the user opened another one. They keep
   * streaming here and are shown again, live, when the user comes back.
   */
  const backgroundChats = shallowReactive(new Map<string, Chat<UI_MESSAGE>>());

  /** Threads of this chat whose answer is streaming, open or not. */
  const runningIds = computed(() =>
    [chatRef.value, ...backgroundChats.values()]
      .filter(chat => isBusyStatus(chat.status))
      .map(chat => chat.id)
  );

  // Drop background chats once their answer ends; memory has the result.
  watch(
    () => [...backgroundChats.entries()].map(([id, chat]) => [id, chat.status]),
    entries => {
      for (const [id, status] of entries as [string, ChatStatus][]) {
        if (isBusyStatus(status)) continue;
        backgroundChats.delete(id);
        resolvedOptions.onBackgroundFinish?.(id);
      }
    }
  );

  /** True when the thread is still answering in the background. */
  const hasLiveChat = (id: string) => backgroundChats.has(id);

  /**
   * Switches to another thread (memory id) with its stored messages. A
   * thread that is still answering keeps running in the background, and a
   * background thread comes back as it is (its messages are ignored).
   */
  const resetChat = (id: string, initialMessages: UI_MESSAGE[] = []) => {
    const current = chatRef.value;
    if (current.id !== id && isBusyStatus(current.status)) {
      backgroundChats.set(current.id, current);
    } else {
      void current.stop();
    }

    const live = backgroundChats.get(id);
    if (live) {
      backgroundChats.delete(id);
      chatRef.value = live;
      return;
    }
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
    hasLiveChat,
    runningIds,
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
