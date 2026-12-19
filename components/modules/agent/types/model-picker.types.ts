import type { AiAgentKind, AiModelTestStatus } from '~/core/types/ai.types';

/** One row of the chat model picker: an API model or a local CLI agent. */
export interface AgentModelOption {
  key: string;
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  label: string;
  groupId: string;
  groupLabel: string;
  icon: string;
  testStatus?: AiModelTestStatus;
}
