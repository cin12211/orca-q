import { homedir } from 'node:os';
import path from 'node:path';
import { getAiLocalToolMeta } from '~/core/constants/ai-local-tools';
import {
  AiLocalToolChatSupport,
  AiLocalToolId,
  type AiLocalToolModel,
} from '~/core/types/ai.types';
import { parseCodexModelCatalog } from './model-catalog';

export enum CliProtocol {
  /** `claude -p --output-format stream-json` */
  ClaudeStreamJson = 'claude-stream-json',
  /** `codex exec --json` */
  CodexExec = 'codex-exec',
  /** Agent Client Protocol over stdio. */
  Acp = 'acp',
  None = 'none',
}

export interface LocalToolDefinition {
  id: AiLocalToolId;
  label: string;
  icon: string;
  binaries: string[];
  /** macOS / Windows app bundles that also count as installed. */
  appPaths: (home: string, platform: NodeJS.Platform) => string[];
  /** Config locations reported as checked (stat only, never read). */
  configPaths: (home: string, platform: NodeJS.Platform) => string[];
  /** Command that prints the sign-in state, and how to read its output. */
  auth?: {
    args: string[];
    parse: (result: {
      ok: boolean;
      stdout: string;
      stderr: string;
    }) => 'signed-in' | 'signed-out' | 'unknown';
  };
  protocol: CliProtocol;
  /** Extra argv to start the ACP server. */
  acpArgs?: string[];
  /**
   * Flag that picks the model on the ACP command line (Gemini `-m`). Without
   * it the model is set on the ACP session, which OpenCode needs.
   */
  acpModelFlag?: string;
  models: AiLocalToolModel[];
  /** Command that prints the models this CLI can use, and how to read it. */
  listModels?: {
    args: string[];
    parse: (stdout: string) => AiLocalToolModel[];
  };
  chatSupport: AiLocalToolChatSupport;
  note?: string;
}

const xdgConfig = (home: string) =>
  process.env.XDG_CONFIG_HOME ?? path.join(home, '.config');

const DEFAULT_MODEL = { id: 'default', label: 'CLI default' };

const RAW_TOOL_DEFINITIONS: LocalToolDefinition[] = [
  {
    id: AiLocalToolId.ClaudeCode,
    label: 'Claude Code',
    icon: 'hugeicons:claude',
    binaries: ['claude'],
    appPaths: () => [],
    configPaths: home => [
      path.join(home, '.claude', 'settings.json'),
      path.join(home, '.claude.json'),
    ],
    auth: {
      args: ['auth', 'status', '--json'],
      parse: ({ stdout }) => {
        try {
          const status = JSON.parse(stdout) as { loggedIn?: unknown };
          if (status.loggedIn === true) return 'signed-in';
          if (status.loggedIn === false) return 'signed-out';
        } catch {
          // older CLIs have no JSON status
        }
        return 'unknown';
      },
    },
    protocol: CliProtocol.ClaudeStreamJson,
    models: [
      DEFAULT_MODEL,
      { id: 'sonnet', label: 'Sonnet' },
      { id: 'opus', label: 'Opus' },
      { id: 'haiku', label: 'Haiku' },
    ],
    chatSupport: AiLocalToolChatSupport.Supported,
  },
  {
    id: AiLocalToolId.Codex,
    label: 'Codex (ChatGPT)',
    icon: 'hugeicons:chat-gpt',
    binaries: ['codex'],
    appPaths: () => [],
    configPaths: home => [
      path.join(
        process.env.CODEX_HOME ?? path.join(home, '.codex'),
        'config.toml'
      ),
      path.join(
        process.env.CODEX_HOME ?? path.join(home, '.codex'),
        'auth.json'
      ),
    ],
    auth: {
      args: ['login', 'status'],
      parse: ({ ok, stdout, stderr }) => {
        const text = `${stdout}\n${stderr}`.toLowerCase();
        if (text.includes('not logged in')) return 'signed-out';
        if (ok && text.includes('logged in')) return 'signed-in';
        return 'unknown';
      },
    },
    protocol: CliProtocol.CodexExec,
    models: [DEFAULT_MODEL],
    listModels: { args: ['debug', 'models'], parse: parseCodexModelCatalog },
    chatSupport: AiLocalToolChatSupport.Supported,
  },
  {
    id: AiLocalToolId.Gemini,
    label: 'Gemini CLI',
    icon: 'hugeicons:google-gemini',
    binaries: ['gemini'],
    appPaths: () => [],
    configPaths: home => [
      path.join(home, '.gemini', 'settings.json'),
      path.join(home, '.gemini', 'oauth_creds.json'),
    ],
    protocol: CliProtocol.Acp,
    acpArgs: ['--acp'],
    acpModelFlag: '-m',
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
    binaries: ['opencode'],
    appPaths: () => [],
    configPaths: home => [
      path.join(xdgConfig(home), 'opencode', 'opencode.json'),
      path.join(home, '.local', 'share', 'opencode', 'auth.json'),
    ],
    protocol: CliProtocol.Acp,
    acpArgs: ['acp'],
    models: [DEFAULT_MODEL],
    chatSupport: AiLocalToolChatSupport.Supported,
  },
  {
    id: AiLocalToolId.Antigravity,
    label: 'Antigravity',
    icon: 'hugeicons:rocket-01',
    binaries: ['antigravity'],
    appPaths: (home, platform) =>
      platform === 'darwin'
        ? [
            '/Applications/Antigravity.app',
            path.join(home, 'Applications', 'Antigravity.app'),
          ]
        : platform === 'win32'
          ? [
              path.join(
                process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'),
                'Programs',
                'Antigravity'
              ),
            ]
          : [],
    configPaths: home => [path.join(home, '.antigravity')],
    protocol: CliProtocol.None,
    models: [DEFAULT_MODEL],
    chatSupport: AiLocalToolChatSupport.DetectOnly,
    note: 'Antigravity runs its agent inside its own app; OrcaQ cannot start chats on it yet.',
  },
  {
    id: AiLocalToolId.ZCode,
    label: 'ZCode',
    icon: 'hugeicons:code',
    binaries: ['zcode'],
    appPaths: (home, platform) =>
      platform === 'darwin'
        ? [
            '/Applications/ZCode.app',
            path.join(home, 'Applications', 'ZCode.app'),
          ]
        : [],
    configPaths: home => [path.join(home, '.zcode')],
    protocol: CliProtocol.None,
    models: [DEFAULT_MODEL],
    chatSupport: AiLocalToolChatSupport.DetectOnly,
    note: 'Use its GLM endpoint as a Custom provider (Anthropic Messages or OpenAI Chat Completions) in AI Providers.',
  },
];

/** Labels, icons, models and notes come from the shared client constant. */
export const LOCAL_TOOL_DEFINITIONS: LocalToolDefinition[] =
  RAW_TOOL_DEFINITIONS.map(tool => {
    const meta = getAiLocalToolMeta(tool.id);
    return meta
      ? {
          ...tool,
          label: meta.label,
          icon: meta.icon,
          models: meta.models,
          chatSupport: meta.chatSupport,
          note: meta.note,
        }
      : tool;
  });

export function getLocalToolDefinition(
  id: AiLocalToolId
): LocalToolDefinition | undefined {
  return LOCAL_TOOL_DEFINITIONS.find(tool => tool.id === id);
}

export const userHome = (): string => homedir();
