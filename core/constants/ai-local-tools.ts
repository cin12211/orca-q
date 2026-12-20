import {
  AiLocalToolChatSupport,
  AiLocalToolId,
  type AiLocalToolModel,
} from '../types/ai.types';

export interface AiLocalToolMeta {
  id: AiLocalToolId;
  label: string;
  icon: string;
  models: AiLocalToolModel[];
  chatSupport: AiLocalToolChatSupport;
  note?: string;
}

const DEFAULT_MODEL = { id: 'default', label: 'CLI default' };

/** Display data shared by the scan (server) and the model picker (client). */
export const AI_LOCAL_TOOLS: AiLocalToolMeta[] = [
  {
    id: AiLocalToolId.ClaudeCode,
    label: 'Claude Code',
    icon: 'hugeicons:claude',
    models: [
      DEFAULT_MODEL,
      // Claude Code has no model list; these are the aliases' current models.
      { id: 'sonnet', label: 'Sonnet', resolvesTo: 'claude-sonnet-5-5' },
      { id: 'opus', label: 'Opus', resolvesTo: 'claude-opus-5-5' },
      { id: 'haiku', label: 'Haiku', resolvesTo: 'claude-haiku-5-5' },
    ],
    chatSupport: AiLocalToolChatSupport.Supported,
  },
  {
    id: AiLocalToolId.Codex,
    label: 'Codex (ChatGPT)',
    icon: 'hugeicons:chat-gpt',
    models: [DEFAULT_MODEL],
    chatSupport: AiLocalToolChatSupport.Supported,
  },
  {
    id: AiLocalToolId.Gemini,
    label: 'Gemini CLI',
    icon: 'hugeicons:google-gemini',
    models: [
      DEFAULT_MODEL,
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    ],
    chatSupport: AiLocalToolChatSupport.Supported,
    note: 'Google now serves Gemini CLI mainly to enterprise licences; consumer accounts may be refused.',
  },
  {
    id: AiLocalToolId.OpenCode,
    label: 'OpenCode',
    icon: 'hugeicons:source-code',
    models: [DEFAULT_MODEL],
    chatSupport: AiLocalToolChatSupport.Supported,
  },
  {
    id: AiLocalToolId.Antigravity,
    label: 'Antigravity',
    icon: 'hugeicons:rocket-01',
    models: [DEFAULT_MODEL],
    chatSupport: AiLocalToolChatSupport.DetectOnly,
    note: 'Antigravity runs its agent inside its own app; OrcaQ cannot start chats on it yet.',
  },
  {
    id: AiLocalToolId.ZCode,
    label: 'ZCode',
    icon: 'hugeicons:code',
    models: [DEFAULT_MODEL],
    chatSupport: AiLocalToolChatSupport.DetectOnly,
    note: 'Use its GLM endpoint as a Custom provider (Anthropic Messages or OpenAI Chat Completions) in AI Providers.',
  },
];

export const getAiLocalToolMeta = (id: string): AiLocalToolMeta | undefined =>
  AI_LOCAL_TOOLS.find(tool => tool.id === id);
