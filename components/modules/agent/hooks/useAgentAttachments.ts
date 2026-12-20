import { useClipboard, useStorage } from '@vueuse/core';
import type { Ref } from 'vue';
import { useTabManagement } from '~/core/composables/useTabManagement';
import type { AgentAttachment, DbAgentMessage } from '../types';
import { collectAgentAttachments } from '../utils/agentAttachments';
import { useFileDownload } from './useFileDownload';

const HIGHLIGHT_MS = 1600;

/** The chat's Attachments panel: what is in it and what its actions do. */
export function useAgentAttachments(
  messages: Ref<DbAgentMessage[]>,
  scrollRoot: Ref<HTMLElement | null>
) {
  const { appendToStarterSqlFile } = useTabManagement();
  const { downloadFile } = useFileDownload();
  const { copy } = useClipboard({ legacy: true });

  const isOpen = useStorage('orcaq-agent-attachments-open', false);
  const highlightedMessageId = ref<string | null>(null);
  let highlightTimer: ReturnType<typeof setTimeout> | undefined;

  const attachments = computed(() => collectAgentAttachments(messages.value));

  /** Scrolls the chat to the message an attachment came from. */
  const reveal = (item: AgentAttachment) => {
    const target = scrollRoot.value?.querySelector<HTMLElement>(
      `[data-agent-message-id="${CSS.escape(item.messageId)}"]`
    );
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    highlightedMessageId.value = item.messageId;
    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => {
      highlightedMessageId.value = null;
    }, HIGHLIGHT_MS);
  };

  const copyCode = (item: AgentAttachment) => {
    if (item.code) void copy(item.code);
  };

  const openInSqlEditor = (item: AgentAttachment) => {
    if (item.code) void appendToStarterSqlFile(item.code);
  };

  const download = (item: AgentAttachment) => {
    if (item.file) void downloadFile(item.file);
  };

  onBeforeUnmount(() => clearTimeout(highlightTimer));

  return {
    isOpen,
    attachments,
    highlightedMessageId,
    reveal,
    copyCode,
    openInSqlEditor,
    download,
  };
}
