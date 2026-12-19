import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  AiLocalToolAuthState,
  AiLocalToolChatSupport,
  AiLocalToolId,
  AiReasoningEffort,
} from '~/core/types/ai.types';
import {
  detectLocalTool,
  displayPath,
  findCliBinary,
  getLocalToolDefinition,
  knownCliDirs,
  probeEnv,
  scanLocalTools,
  type DetectDeps,
} from '~/server/infrastructure/ai/local-tools';

const dir = mkdtempSync(path.join(tmpdir(), 'orcaq-bin-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('augmented PATH', () => {
  it('finds an executable on the given path', () => {
    const file = path.join(dir, 'fake-agent');
    writeFileSync(file, '#!/bin/sh\necho 1.0\n');
    chmodSync(file, 0o755);

    expect(findCliBinary('fake-agent', dir, 'darwin')).toBe(file);
    expect(findCliBinary('missing-agent', dir, 'darwin')).toBeNull();
  });

  it('lists install folders per platform', () => {
    expect(knownCliDirs('darwin', '/Users/a')).toContain('/opt/homebrew/bin');
    expect(knownCliDirs('linux', '/home/a')).not.toContain('/opt/homebrew/bin');
    expect(
      knownCliDirs('win32', 'C:\\Users\\a', { APPDATA: 'C:\\AppData' })[0]
    ).toContain('npm');
  });

  it('strips provider credentials from probe envs', () => {
    const env = probeEnv({
      PATH: '/bin',
      OPENAI_API_KEY: 'x',
      ANTHROPIC_API_KEY: 'y',
      ELECTRON_RUN_AS_NODE: '1',
      HOME: '/h',
    });
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined();
    expect(env.HOME).toBe('/h');
  });

  it('shortens home paths for display', () => {
    expect(displayPath('/Users/a/.codex/config.toml', '/Users/a')).toBe(
      '~/.codex/config.toml'
    );
  });
});

const deps = (overrides: Partial<DetectDeps> = {}): DetectDeps => ({
  home: '/Users/a',
  platform: 'darwin',
  findBinary: name => (name === 'claude' ? '/Users/a/.local/bin/claude' : null),
  exists: filePath => filePath.endsWith('settings.json'),
  run: async (_file, args) =>
    args[0] === '--version'
      ? {
          ok: true,
          stdout: '2.1.332 (Claude Code)\n',
          stderr: '',
          code: 0,
          timedOut: false,
        }
      : {
          ok: true,
          stdout: '{"loggedIn":true,"email":"x"}',
          stderr: '',
          code: 0,
          timedOut: false,
        },
  probeAcp: async () => null,
  ...overrides,
});

describe('detectLocalTool', () => {
  it('reports a signed-in Claude Code without reading its files', async () => {
    const result = await detectLocalTool(
      getLocalToolDefinition(AiLocalToolId.ClaudeCode)!,
      deps()
    );

    expect(result).toMatchObject({
      found: true,
      binaryPath: '~/.local/bin/claude',
      version: '2.1.332 (Claude Code)',
      auth: AiLocalToolAuthState.SignedIn,
      chatSupport: AiLocalToolChatSupport.Supported,
      commandsRun: ['claude --version', 'claude auth status --json'],
    });
    expect(result.checkedPaths).toEqual([
      { path: '~/.claude/settings.json', exists: true },
      { path: '~/.claude.json', exists: false },
    ]);
    expect(JSON.stringify(result)).not.toContain('"email"');
  });

  it('parses codex login status', async () => {
    const result = await detectLocalTool(
      getLocalToolDefinition(AiLocalToolId.Codex)!,
      deps({
        findBinary: () => '/usr/local/bin/codex',
        run: async (_file, args) => ({
          ok: true,
          stdout:
            args[0] === 'login'
              ? 'Logged in using ChatGPT\n'
              : 'codex-cli 0.172.0\n',
          stderr: '',
          code: 0,
          timedOut: false,
        }),
      })
    );
    expect(result.auth).toBe(AiLocalToolAuthState.SignedIn);
    expect(result.version).toBe('codex-cli 0.172.0');
  });

  it('lists codex models from its own catalog', async () => {
    const catalog = JSON.stringify({
      models: [
        {
          slug: 'gpt-new',
          display_name: 'GPT-New',
          visibility: 'list',
          supported_reasoning_levels: [
            { effort: 'low' },
            { effort: 'high' },
            { effort: 'xhigh' },
          ],
        },
        { slug: 'gpt-hidden', display_name: 'Hidden', visibility: 'hide' },
      ],
    });
    const calls: Array<{ args: string[]; maxBuffer?: number }> = [];
    const result = await detectLocalTool(
      getLocalToolDefinition(AiLocalToolId.Codex)!,
      deps({
        findBinary: () => '/usr/local/bin/codex',
        run: async (_file, args, options) => {
          calls.push({ args, maxBuffer: options?.maxBuffer });
          return {
            ok: true,
            stdout: args[0] === 'debug' ? catalog : 'codex-cli 0.178.0\n',
            stderr: '',
            code: 0,
            timedOut: false,
          };
        },
      })
    );

    expect(result.models).toEqual([
      { id: 'default', label: 'CLI default' },
      {
        id: 'gpt-new',
        label: 'GPT-New',
        efforts: [AiReasoningEffort.Low, AiReasoningEffort.High],
      },
    ]);
    expect(result.commandsRun).toContain('codex debug models');
    expect(calls.find(call => call.args[0] === 'debug')?.maxBuffer).toBe(
      16 * 1024 * 1024
    );
  });

  it('keeps the static codex list when the catalog fails', async () => {
    const result = await detectLocalTool(
      getLocalToolDefinition(AiLocalToolId.Codex)!,
      deps({
        findBinary: () => '/usr/local/bin/codex',
        run: async (_file, args) => ({
          ok: args[0] !== 'debug',
          stdout: args[0] === 'debug' ? '' : 'codex-cli 0.100.0\n',
          stderr: 'unknown command',
          code: args[0] === 'debug' ? 2 : 0,
          timedOut: false,
        }),
      })
    );
    expect(result.models).toEqual([{ id: 'default', label: 'CLI default' }]);
  });

  it('lists OpenCode models from an empty ACP session', async () => {
    const result = await detectLocalTool(
      getLocalToolDefinition(AiLocalToolId.OpenCode)!,
      deps({
        findBinary: () => '/usr/local/bin/opencode',
        probeAcp: async () => ({
          current: 'p/a',
          models: [{ id: 'p/a', label: 'P/A' }],
          via: 'config',
          configId: 'model',
        }),
      })
    );
    expect(result.models).toEqual([
      { id: 'default', label: 'CLI default' },
      { id: 'p/a', label: 'P/A' },
    ]);
    expect(result.commandsRun.at(-1)).toContain('opencode acp');
  });

  it('marks app-only installs as detect-only', async () => {
    const result = await detectLocalTool(
      getLocalToolDefinition(AiLocalToolId.Antigravity)!,
      deps({
        findBinary: () => null,
        exists: filePath => filePath === '/Applications/Antigravity.app',
      })
    );
    expect(result).toMatchObject({
      found: true,
      appPath: '/Applications/Antigravity.app',
      chatSupport: AiLocalToolChatSupport.DetectOnly,
      commandsRun: [],
    });
  });

  it('scans every known tool', async () => {
    const response = await scanLocalTools(
      deps({ findBinary: () => null, exists: () => false })
    );
    expect(response.tools.map(tool => tool.id).sort()).toEqual(
      Object.values(AiLocalToolId).sort()
    );
    expect(response.tools.every(tool => !tool.found)).toBe(true);
  });
});
