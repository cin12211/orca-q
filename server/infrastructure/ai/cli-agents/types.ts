import type { AiReasoningEffort } from '~/core/types/ai.types';

/** What every CLI driver reports, whatever its wire protocol. */
export type CliAgentEvent =
  | { type: 'session'; sessionId: string }
  /** The real model the CLI runs, e.g. what the `sonnet` alias points to. */
  | { type: 'model'; model: string }
  | { type: 'text-delta'; id: string; delta: string }
  | { type: 'reasoning-delta'; id: string; delta: string }
  | {
      type: 'tool-start';
      toolCallId: string;
      toolName: string;
      input: unknown;
    }
  | {
      type: 'tool-end';
      toolCallId: string;
      output: unknown;
      isError: boolean;
    }
  | { type: 'error'; message: string };

export interface CliTurnInput {
  binaryPath: string;
  prompt: string;
  systemPrompt: string;
  /** `default` keeps the CLI's own model setting. */
  modelId: string;
  /** Effort level picked in the chat. */
  effort?: AiReasoningEffort;
  /** Session to resume, from the thread metadata. */
  sessionId?: string;
  mcpUrl: string;
  mcpToken: string;
  /** Empty scratch folder the CLI runs in. */
  cwd: string;
  env: NodeJS.ProcessEnv;
  /** Extra argv for ACP agents (`--acp`, `acp`). */
  acpArgs?: string[];
  /** Command-line flag for the model (`-m`); else it is set on the session. */
  acpModelFlag?: string;
}

export interface CliTurnHandle {
  /** Resolves when the CLI exits; rejects on spawn or protocol failure. */
  done: Promise<void>;
  kill: () => void;
}

export type CliEventSink = (event: CliAgentEvent) => void;

/** MCP tool names arrive prefixed (`mcp__orcaq__run_query`, `orcaq.run_query`). */
export function stripMcpPrefix(toolName: string): string {
  return toolName.replace(/^mcp__orcaq__/, '').replace(/^orcaq[.:/]/, '');
}

export const ORCAQ_MCP_SERVER_NAME = 'orcaq';
