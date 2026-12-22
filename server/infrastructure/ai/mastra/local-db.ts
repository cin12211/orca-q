import { createClient, type Client } from '@libsql/client';
import { ensureAiMemoryDir, resolveAiMemoryPath } from './memory-path';

/**
 * OrcaQ's own tables in the chat memory file, next to Mastra's: chat
 * projects and agent skills.
 */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS orcaq_ai_projects (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    name TEXT NOT NULL,
    icon TEXT NOT NULL,
    instructions TEXT NOT NULL DEFAULT '',
    settings TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS orcaq_ai_projects_workspace
    ON orcaq_ai_projects (workspace_id)`,
  `CREATE TABLE IF NOT EXISTS orcaq_ai_skills (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    instructions TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    builtin TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
];

let client: Client | null = null;
let ready: Promise<void> | null = null;

export async function getAiDb(): Promise<Client> {
  if (!client) {
    const filePath = resolveAiMemoryPath();
    ensureAiMemoryDir(filePath);
    client = createClient({ url: `file:${filePath}` });
  }
  ready ??= client
    .batch(SCHEMA, 'write')
    .then(() => undefined)
    .catch(error => {
      ready = null;
      throw error;
    });
  await ready;
  return client;
}

/** Closes the connection (tests switch memory files between suites). */
export async function closeAiDb(): Promise<void> {
  client?.close();
  client = null;
  ready = null;
}
