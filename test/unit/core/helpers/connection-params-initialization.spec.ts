import { describe, expect, it } from 'vitest';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { getConnectionParams } from '~/core/helpers/connection-helper';
import {
  EConnectionMethod,
  EInitializationErrorMode,
  type Connection,
} from '~/core/types/entities/connection.entity';

describe('getConnectionParams initialization', () => {
  it('forwards the connection Initialization SQL', () => {
    const initialization = {
      sql: "SET app.tenant_id = 'acme'",
      statements: ["SET app.tenant_id = 'acme'"],
      onError: EInitializationErrorMode.Stop,
    };
    const connection = {
      id: 'c1',
      workspaceId: 'w1',
      name: 'pg',
      type: DatabaseClientType.POSTGRES,
      method: EConnectionMethod.FORM,
      host: 'localhost',
      initialization,
      createdAt: '2026-12-02',
    } as Connection;

    expect(getConnectionParams(connection).initialization).toEqual(
      initialization
    );
  });
});
