import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import {
  AiLocalToolAuthState,
  AiLocalToolChatSupport,
  type AiLocalToolScanResult,
  type AiLocalToolsScanResponse,
} from '~/core/types/ai.types';
import { findCliBinary } from './augmented-path';
import { runCommand, type CommandResult } from './run-command';
import {
  LOCAL_TOOL_DEFINITIONS,
  type LocalToolDefinition,
} from './tool-catalog';

export interface DetectDeps {
  home: string;
  platform: NodeJS.Platform;
  findBinary: (name: string) => string | null;
  exists: (filePath: string) => boolean;
  run: (file: string, args: string[]) => Promise<CommandResult>;
}

const defaultDeps = (): DetectDeps => ({
  home: homedir(),
  platform: process.platform,
  findBinary: name => findCliBinary(name),
  exists: existsSync,
  run: (file, args) => runCommand(file, args),
});

/** `~/…` for display, so the UI does not print the user name. */
export const displayPath = (filePath: string, home: string): string =>
  filePath.startsWith(home + path.sep)
    ? `~${filePath.slice(home.length)}`
    : filePath;

const firstLine = (text: string): string =>
  text.trim().split(/\r?\n/)[0]?.trim().slice(0, 120) ?? '';

const AUTH_STATE: Record<string, AiLocalToolAuthState> = {
  'signed-in': AiLocalToolAuthState.SignedIn,
  'signed-out': AiLocalToolAuthState.SignedOut,
  unknown: AiLocalToolAuthState.Unknown,
};

export async function detectLocalTool(
  tool: LocalToolDefinition,
  deps: DetectDeps = defaultDeps()
): Promise<AiLocalToolScanResult> {
  const commandsRun: string[] = [];
  const binaryPath =
    tool.binaries.map(name => deps.findBinary(name)).find(Boolean) ?? undefined;
  const appPath = tool
    .appPaths(deps.home, deps.platform)
    .find(candidate => deps.exists(candidate));
  const checkedPaths = tool
    .configPaths(deps.home, deps.platform)
    .map(candidate => ({
      path: displayPath(candidate, deps.home),
      exists: deps.exists(candidate),
    }));

  let version: string | undefined;
  let auth = AiLocalToolAuthState.Unknown;
  let authSource: string | undefined;

  if (binaryPath) {
    const name = path.basename(binaryPath);
    commandsRun.push(`${name} --version`);
    const result = await deps.run(binaryPath, ['--version']);
    if (result.ok) version = firstLine(result.stdout || result.stderr);

    if (tool.auth) {
      authSource = `${name} ${tool.auth.args.join(' ')}`;
      commandsRun.push(authSource);
      const authResult = await deps.run(binaryPath, tool.auth.args);
      auth =
        AUTH_STATE[tool.auth.parse(authResult)] ?? AiLocalToolAuthState.Unknown;
    }
  }

  const found = Boolean(binaryPath || appPath);
  // A CLI is needed to chat; an app bundle alone is detect-only.
  const chatSupport =
    binaryPath && tool.chatSupport === AiLocalToolChatSupport.Supported
      ? AiLocalToolChatSupport.Supported
      : AiLocalToolChatSupport.DetectOnly;

  return {
    id: tool.id,
    label: tool.label,
    icon: tool.icon,
    found,
    binaryPath: binaryPath ? displayPath(binaryPath, deps.home) : undefined,
    appPath: appPath ? displayPath(appPath, deps.home) : undefined,
    version,
    auth,
    authSource,
    chatSupport,
    models: tool.models,
    checkedPaths,
    commandsRun,
    note: tool.note,
  };
}

/**
 * Looks for the supported agent CLIs. It checks whether config files exist
 * but never opens them, and learns the sign-in state from the CLI itself.
 */
export async function scanLocalTools(
  deps: DetectDeps = defaultDeps()
): Promise<AiLocalToolsScanResponse> {
  const tools = await Promise.all(
    LOCAL_TOOL_DEFINITIONS.map(tool => detectLocalTool(tool, deps))
  );

  return {
    scannedAt: new Date().toISOString(),
    platform: deps.platform,
    tools,
  };
}
