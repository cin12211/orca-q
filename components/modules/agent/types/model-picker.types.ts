import type {
  AiAgentKind,
  AiModelTestStatus,
  AiReasoningEffort,
} from '~/core/types/ai.types';

/** One row of the chat model picker: an API model or a local CLI agent. */
export interface AgentModelOption {
  key: string;
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  label: string;
  /** Name inside its group in the picker, e.g. `Sonnet` under Claude Code. */
  rowLabel: string;
  /** Compact name for the prompt box, e.g. `Sonnet 5.5`. */
  shortLabel: string;
  groupId: string;
  groupLabel: string;
  icon: string;
  testStatus?: AiModelTestStatus;
  /** The real model behind an alias, e.g. `claude-sonnet-…`, once known. */
  detail?: string;
  /** Effort levels the model accepts; absent when unknown. */
  efforts?: AiReasoningEffort[];
}
