import type { InjectionKey, Ref } from 'vue';

/** How "Working…" and running steps animate: Settings › AI › Chat. */
export type AgentThinkingStyle = 'shimmer' | 'scramble';

/** The chat container provides the setting; the step labels read it. */
export const AGENT_THINKING_STYLE_KEY: InjectionKey<
  Readonly<Ref<AgentThinkingStyle>>
> = Symbol('agentThinkingStyle');
