import type { Connection } from '~/core/types/entities/connection.entity';
import { SQLite3Storage } from '../SQLite3Storage';
import { getKnex } from '../knex-db';
import type { ConnectionRow } from '../schema';

class ConnectionSQLiteStorage extends SQLite3Storage<Connection> {
  readonly name = 'connectionSQLite';
  readonly tableName = 'connections';

  toRow(c: Connection): Record<string, unknown> {
    return {
      id: c.id,
      workspaceId: c.workspaceId,
      name: c.name,
      type: c.type,
      method: c.method,
      providerKind: c.providerKind ?? null,
      connectionString: c.connectionString ?? null,
      host: c.host ?? null,
      port: c.port ?? null,
      username: c.username ?? null,
      password: c.password ?? null,
      database: c.database ?? null,
      serviceName: c.serviceName ?? null,
      filePath: c.filePath ?? null,
      managedSqlite: c.managedSqlite ? JSON.stringify(c.managedSqlite) : null,
      broker: c.broker ? JSON.stringify(c.broker) : null,
      ssl: c.ssl ? JSON.stringify(c.ssl) : null,
      ssh: c.ssh ? JSON.stringify(c.ssh) : null,
      initialization: c.initialization
        ? JSON.stringify(c.initialization)
        : null,
      tagIds: c.tagIds ? JSON.stringify(c.tagIds) : null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt ?? null,
    };
  }

  fromRow(row: Record<string, unknown>): Connection {
    const r = row as unknown as ConnectionRow;
    return {
      id: r.id,
      workspaceId: r.workspaceId,
      name: r.name,
      type: r.type as Connection['type'],
      method: r.method as Connection['method'],
      providerKind: r.providerKind as Connection['providerKind'],
      connectionString: r.connectionString ?? undefined,
      host: r.host ?? undefined,
      port: r.port ?? undefined,
      username: r.username ?? undefined,
      password: r.password ?? undefined,
      database: r.database ?? undefined,
      serviceName: r.serviceName ?? undefined,
      filePath: r.filePath ?? undefined,
      managedSqlite: r.managedSqlite ? JSON.parse(r.managedSqlite) : undefined,
      broker: r.broker ? JSON.parse(r.broker) : undefined,
      ssl: r.ssl ? JSON.parse(r.ssl) : undefined,
      ssh: r.ssh ? JSON.parse(r.ssh) : undefined,
      initialization: r.initialization
        ? JSON.parse(r.initialization)
        : undefined,
      tagIds: r.tagIds ? JSON.parse(r.tagIds) : undefined,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt ?? undefined,
    };
  }

  async getAll(): Promise<Connection[]> {
    return this.getMany();
  }

  async getByWorkspaceId(wsId: string): Promise<Connection[]> {
    const rows = (await this.db(this.tableName)
      .where({ workspaceId: wsId })
      .orderBy('createdAt', 'asc')) as Record<string, unknown>[];
    return rows.map(r => this.fromRow(r));
  }
}

export const connectionSQLiteStorage = new ConnectionSQLiteStorage(getKnex());
