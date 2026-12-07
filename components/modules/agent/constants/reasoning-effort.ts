import { AiReasoningEffort } from '~/core/types/ai.types';

export const AGENT_EFFORT_OPTIONS: Array<{
  value: AiReasoningEffort;
  label: string;
  description: string;
}> = [
  {
    value: AiReasoningEffort.Auto,
    label: 'Auto',
    description: 'Model default',
  },
  {
    value: AiReasoningEffort.Off,
    label: 'Off',
    description: 'Answer without thinking (fastest)',
  },
  {
    value: AiReasoningEffort.Low,
    label: 'Low',
    description: 'Quick reasoning',
  },
  { value: AiReasoningEffort.Medium, label: 'Medium', description: 'Balanced' },
  {
    value: AiReasoningEffort.High,
    label: 'High',
    description: 'Deep reasoning, slower',
  },
];
