import { randomBytes, timingSafeEqual } from 'node:crypto';
import { McpConnectionAccess, type McpSession } from '~/core/persist/normalize';
import type { Connection } from '~/core/types/entities/connection.entity';
import type { McpChatContext } from './chat-tools';
import type { McpConnectionSource } from './mcp-server';

/** A grant outlives one CLI turn only by this much if never revoked. */
const DEFAULT_TTL_MS = 30 * 60_000;

export interface McpChatGrant {
  token: string;
  connection: Connection;
  expiresAt: number;
  approveWrite: (input: {
    connection: Connection;
    sql: string;
  }) => Promise<boolean>;
  /** Chat tools' settings: the user's time zone, where exports go. */
  chat?: McpChatContext;
}

const grants = new Map<string, McpChatGrant>();

function purgeExpired(now = Date.now()) {
  for (const [token, grant] of grants) {
    if (grant.expiresAt <= now) grants.delete(token);
  }
}

/**
 * Issues a bearer token for one OrcaQ chat turn run by a local agent CLI.
 * It only reaches `connection`, works whether or not the user turned the MCP
 * server on, and every data change waits for `approveWrite`.
 */
export function issueMcpChatGrant(input: {
  connection: Connection;
  approveWrite: McpChatGrant['approveWrite'];
  chat?: McpChatContext;
  ttlMs?: number;
}): { token: string; revoke: () => void } {
  purgeExpired();

  const token = `orcaq-chat-${randomBytes(24).toString('hex')}`;
  grants.set(token, {
    token,
    connection: input.connection,
    approveWrite: input.approveWrite,
    chat: input.chat,
    expiresAt: Date.now() + (input.ttlMs ?? DEFAULT_TTL_MS),
  });

  return { token, revoke: () => grants.delete(token) };
}

export function findMcpChatGrant(token: string | null): McpChatGrant | null {
  if (!token) return null;
  purgeExpired();

  for (const grant of grants.values()) {
    const a = Buffer.from(grant.token);
    const b = Buffer.from(token);
    if (a.length === b.length && timingSafeEqual(a, b)) return grant;
  }
  return null;
}

export function createChatGrantSession(grant: McpChatGrant): McpSession {
  return {
    id: `chat:${grant.connection.id}`,
    name: 'OrcaQ chat',
    token: '',
    requireToken: true,
    createdAt: new Date().toISOString(),
    workspaceAccess: {},
    connectionAccess: { [grant.connection.id]: McpConnectionAccess.Write },
  };
}

export function createChatGrantSource(
  grant: McpChatGrant
): McpConnectionSource {
  const entry = {
    connection: grant.connection,
    access: McpConnectionAccess.Write,
  };

  return {
    label: `the OrcaQ chat for connection "${grant.connection.name}"`,
    list: async () => [entry],
    get: async connectionId => {
      if (connectionId !== grant.connection.id) {
        throw new Error(
          `This chat can only use connection "${grant.connection.id}" (${grant.connection.name}).`
        );
      }
      return entry;
    },
    workspaceNames: async () => new Map(),
    approveWrite: grant.approveWrite,
    chat: grant.chat ?? {},
  };
}
