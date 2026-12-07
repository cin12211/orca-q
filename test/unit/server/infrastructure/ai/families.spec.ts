import { describe, expect, it } from 'vitest';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import type { Connection } from '~/core/types/entities/connection.entity';
import { EConnectionMethod } from '~/core/types/entities/connection.entity';
import { buildCliAgentSystemPrompt } from '~/server/infrastructure/ai/cli-agents';
import {
  buildFamilySystemPrompt,
  createFamilyMcpTools,
  resolveRequestFamily,
  resolveSqlClientType,
  resolveSqlDialect,
  withoutConnectionId,
} from '~/server/infrastructure/ai/mastra';
import {
  assertReadOnlyPipeline,
  toRedisInput,
  truncateRedisValue,
} from '~/server/infrastructure/mcp/nosql';

const connection = (type: DatabaseClientType): Connection =>
  ({
    id: 'c1',
    name: 'My conn',
    type,
    method: EConnectionMethod.FORM,
    host: 'localhost',
    port: '6379',
  }) as Connection;

describe('agent request routing', () => {
  it('routes families from the connection type', () => {
    expect(resolveRequestFamily({ type: DatabaseClientType.REDIS })).toBe(
      'redis'
    );
    expect(
      resolveRequestFamily({
        connection: connection(DatabaseClientType.MONGODB),
      })
    ).toBe('mongodb');
    expect(resolveRequestFamily({ type: DatabaseClientType.KAFKA })).toBe(
      'kafka'
    );
    expect(resolveRequestFamily({ type: DatabaseClientType.DUCKDB })).toBe(
      'sql'
    );
    expect(resolveRequestFamily({})).toBe('sql');
  });

  it('keeps the real SQL client type and dialect (no more postgres fallback)', () => {
    expect(resolveSqlClientType({ type: DatabaseClientType.MSSQL })).toBe(
      DatabaseClientType.MSSQL
    );
    expect(resolveSqlClientType({ type: DatabaseClientType.MYSQL2 })).toBe(
      DatabaseClientType.MYSQL
    );
    expect(resolveSqlClientType({ type: DatabaseClientType.REDIS })).toBe(
      DatabaseClientType.POSTGRES
    );
    expect(resolveSqlDialect({ type: DatabaseClientType.MSSQL })).toBe('mssql');
    expect(resolveSqlDialect({ type: DatabaseClientType.DUCKDB })).toBe(
      'duckdb'
    );
    expect(resolveSqlDialect({ type: DatabaseClientType.MARIADB })).toBe(
      'mysql'
    );
    expect(resolveSqlDialect({ type: DatabaseClientType.COCKROACHDB })).toBe(
      'postgresql'
    );
    expect(
      resolveSqlDialect({ dialect: 'oracle', type: DatabaseClientType.MYSQL })
    ).toBe('oracle');
  });
});

describe('family prompts', () => {
  it('describes the family tools for API and CLI agents', () => {
    expect(
      buildFamilySystemPrompt(connection(DatabaseClientType.REDIS), 'redis')
    ).toContain('redis_scan_keys');
    expect(
      buildCliAgentSystemPrompt(connection(DatabaseClientType.MONGODB))
    ).toContain('mongo_find');
    expect(
      buildCliAgentSystemPrompt(connection(DatabaseClientType.POSTGRES))
    ).toContain('run_query');
  });
});

describe('read-only NoSQL helpers', () => {
  it('refuses aggregation stages that write', () => {
    expect(() =>
      assertReadOnlyPipeline([{ $match: {} }, { $out: 'x' }])
    ).toThrow('$out');
    expect(() => assertReadOnlyPipeline([{ $merge: { into: 'x' } }])).toThrow(
      '$merge'
    );
    expect(() =>
      assertReadOnlyPipeline([{ $group: { _id: '$a' } }])
    ).not.toThrow();
  });

  it('cuts long Redis values', () => {
    const value = truncateRedisValue({
      value: 'x'.repeat(5000),
      items: ['a'],
    }) as {
      value: string;
      items: string[];
    };
    expect(value.value.length).toBeLessThan(4100);
    expect(value.value).toContain('(5000 chars)');
    expect(value.items).toEqual(['a']);
  });

  it('maps a connection to Redis runtime input', () => {
    expect(toRedisInput(connection(DatabaseClientType.REDIS), 2)).toMatchObject(
      {
        host: 'localhost',
        port: '6379',
        databaseIndex: 2,
        disableReconnect: true,
      }
    );
  });

  it('hides connectionId from tool schemas', () => {
    expect(
      withoutConnectionId({
        type: 'object',
        properties: { connectionId: {}, key: {} },
        required: ['connectionId', 'key'],
      })
    ).toEqual({ type: 'object', properties: { key: {} }, required: ['key'] });
  });
});

describe('createFamilyMcpTools', () => {
  it('exposes only the family tools, without connectionId', async () => {
    const { tools, close } = await createFamilyMcpTools(
      connection(DatabaseClientType.REDIS),
      'redis'
    );
    expect(Object.keys(tools).sort()).toEqual([
      'redis_get_key',
      'redis_list_databases',
      'redis_overview',
      'redis_scan_keys',
    ]);
    await close();
  });

  it('returns no tools for SQL', async () => {
    const { tools } = await createFamilyMcpTools(
      connection(DatabaseClientType.POSTGRES),
      'sql'
    );
    expect(tools).toEqual({});
  });
});
