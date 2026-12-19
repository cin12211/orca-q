import type { Ref } from 'vue';
import type {
  AgentCliModelMetadata,
  AgentMessageLayout,
  DbAgentMessage,
} from '../types';
import {
  formatTurnTime,
  formatWorkDuration,
  TURN_GAP_MS,
} from '../utils/chatDisplay';
import { isQuizAnswers } from '../utils/quizAnswers';

interface StoredMetadata extends AgentCliModelMetadata {
  createdAt?: string;
  /** How long the answer took, set by the server for CLI agents. */
  durationMs?: number;
}

const metadataOf = (message: DbAgentMessage) =>
  (message.metadata ?? {}) as StoredMetadata;

const createdAtOf = (message: DbAgentMessage): Date | undefined => {
  const value = metadataOf(message).createdAt;
  const date = value ? new Date(value) : undefined;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
};

/** The text of a reply sent from a clarification card. */
const quizReplyTo = (next?: DbAgentMessage) => {
  if (next?.role !== 'user') return undefined;
  const text = (next.parts ?? [])
    .map(part => (part.type === 'text' ? part.text : ''))
    .join('');
  return isQuizAnswers(text) ? text : undefined;
};

/**
 * Lays out the chat: how long each answer took, which model wrote it, and
 * where time separators go.
 */
export function useAgentChatLayout(
  messages: Ref<DbAgentMessage[]>,
  isBusy: Ref<boolean>
) {
  /** Durations measured in this window, by assistant message id. */
  const measured = ref<Record<string, number>>({});
  let turnStartedAt: number | null = null;

  watch(isBusy, busy => {
    if (busy) {
      turnStartedAt = Date.now();
      return;
    }
    const last = messages.value.at(-1);
    if (turnStartedAt !== null && last?.role === 'assistant') {
      measured.value = {
        ...measured.value,
        [last.id]: Date.now() - turnStartedAt,
      };
    }
    turnStartedAt = null;
  });

  const durationOf = (message: DbAgentMessage, previous?: DbAgentMessage) => {
    const stored = metadataOf(message).durationMs;
    if (typeof stored === 'number' && stored > 0) return stored;
    if (measured.value[message.id]) return measured.value[message.id];
    // Older answers: the gap between the question and the answer.
    const asked = previous?.role === 'user' ? createdAtOf(previous) : undefined;
    const answered = createdAtOf(message);
    if (asked && answered) {
      const gap = answered.getTime() - asked.getTime();
      if (gap > 1000) return gap;
    }
    return undefined;
  };

  const layouts = computed<AgentMessageLayout[]>(() => {
    let lastTime: Date | undefined;

    return messages.value.map((message, index) => {
      const createdAt = createdAtOf(message);
      const separator =
        message.role === 'user' &&
        createdAt &&
        (!lastTime || createdAt.getTime() - lastTime.getTime() > TURN_GAP_MS)
          ? formatTurnTime(createdAt)
          : undefined;
      if (createdAt) lastTime = createdAt;

      if (message.role !== 'assistant') {
        return { message, separator };
      }

      const duration = durationOf(message, messages.value[index - 1]);
      return {
        message,
        duration: duration ? formatWorkDuration(duration) : undefined,
        separator,
        cliModel: metadataOf(message).cliModel,
        quizAnswers: quizReplyTo(messages.value[index + 1]),
      };
    });
  });

  return { layouts };
}
