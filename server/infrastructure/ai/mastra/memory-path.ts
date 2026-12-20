import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import {
  DESKTOP_PERSIST_DB_PATH_ENV,
  isDesktopRuntime,
} from '~/server/infrastructure/mcp';

/** Overrides where the NPX build keeps chat memory. */
export const AI_MEMORY_PATH_ENV = 'ORCAQ_AI_MEMORY_PATH';

const MEMORY_FILE_NAME = 'orcaq-ai-memory.db';

/**
 * Desktop keeps chat memory next to its persist database; NPX uses
 * `~/.orcaq/` unless ORCAQ_AI_MEMORY_PATH says otherwise.
 */
export function resolveAiMemoryPath(
  env: NodeJS.ProcessEnv = process.env
): string {
  const override = env[AI_MEMORY_PATH_ENV];
  if (override) return path.resolve(override);

  const persistDb = env[DESKTOP_PERSIST_DB_PATH_ENV];
  if (isDesktopRuntime() && persistDb) {
    return path.join(path.dirname(path.resolve(persistDb)), MEMORY_FILE_NAME);
  }

  return path.join(homedir(), '.orcaq', MEMORY_FILE_NAME);
}

export function ensureAiMemoryDir(filePath: string): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
}
