import type { AgentPartSlot } from '../types';
import { CLARIFICATION_TOOLS } from './quizAnswers';
import { agentToolNameOf, resolveToolBlock } from './toolBlocks';

/** Pure helpers for how the agent chat looks: labels, durations, groups. */

/** `31s`, `2m 5s`, `1h 3m`. */
export function formatWorkDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const rest = seconds % 60;
    return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

/**
 * A short model name for the prompt box: `claude-sonnet-5-5` becomes
 * `Sonnet 5.5`; other ids are returned as they are.
 */
export function shortModelName(model: string): string {
  const claude = /^claude-([a-z]+)-(\d{1,2}(?:-\d{1,2})*)(?:-\d{8})?$/i.exec(
    model
  );
  if (claude) {
    const family = claude[1]!;
    const version = claude[2]!.replace(/-/g, '.');
    return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${version}`;
  }
  return model;
}

/** Two turns further apart than this get a time separator between them. */
export const TURN_GAP_MS = 30 * 60 * 1000;

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** `Today 4:36 PM`, `Yesterday 4:36 PM`, `Dec 12, 4:36 PM`. */
export function formatTurnTime(date: Date, now = new Date()): string {
  const time = date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (sameDay(date, now)) return `Today ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return `Yesterday ${time}`;
  const day = date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  return `${day}, ${time}`;
}

export interface AgentPartTraits {
  type: string;
  /** A tool part whose output has its own view (table, chart, ERD). */
  hasRichOutput?: boolean;
  /** A tool part that waits for, or showed, the user's approval. */
  hasApproval?: boolean;
  /** A text or reasoning part with no text yet. */
  isEmpty?: boolean;
}

const isTool = (type: string) =>
  type === 'dynamic-tool' || type.startsWith('tool-');

const isWorkStep = (part: AgentPartTraits) =>
  part.type === 'reasoning' ||
  (isTool(part.type) && !part.hasRichOutput && !part.hasApproval);

/**
 * Where each part goes. Text after the last work step (thinking, or a tool
 * with nothing to show) is the answer; text before it was written on the way.
 */
export function slotAgentParts(parts: AgentPartTraits[]): AgentPartSlot[] {
  const lastStep = parts.reduce(
    (last, part, index) => (isWorkStep(part) ? index : last),
    -1
  );

  return parts.map((part, index) => {
    if (part.isEmpty) return 'hidden';
    if (part.type === 'reasoning') return 'work';
    if (part.type === 'data-cli-approval') return 'result';
    if (isTool(part.type)) {
      return part.hasRichOutput || part.hasApproval ? 'result' : 'work';
    }
    if (part.type === 'text') return index > lastStep ? 'result' : 'work';
    return 'hidden';
  });
}

/** Slots for the parts of an AI SDK assistant message. */
export function slotAgentMessageParts(
  parts: Array<Record<string, unknown>>
): AgentPartSlot[] {
  return slotAgentParts(
    parts.map(part => {
      const type = String(part.type ?? '');
      return {
        type,
        // Tools with a block (table, chart, ERD, file) show it in the answer.
        hasRichOutput:
          isTool(type) &&
          (resolveToolBlock(part) !== null ||
            (CLARIFICATION_TOOLS.has(agentToolNameOf(part)) &&
              part.state === 'output-available')),
        hasApproval: Boolean(part.approval),
        isEmpty:
          (type === 'text' || type === 'reasoning') &&
          !String(part.text ?? '').trim(),
      };
    })
  );
}
