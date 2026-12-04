import { describe, expect, it } from 'vitest';
import { fromConnectionRow } from '~/server/infrastructure/mcp/desktop-store';

describe('fromConnectionRow', () => {
  const row = {
    id: 'c1',
    workspace_id: 'w1',
    name: 'pg',
    type: 'postgres',
    method: 'string',
    connection_string: 'postgresql://u:p@localhost:5432/db',
    created_at: '2026-12-04',
  };

  it('keeps the Initialization SQL, so MCP sessions run it too', () => {
    const initialization = {
      sql: "SET app.tenant_id = 'acme';",
      onError: 'stop',
    };

    expect(
      fromConnectionRow({
        ...row,
        initialization: JSON.stringify(initialization),
      }).initialization
    ).toEqual(initialization);
  });

  it('leaves initialization undefined when the column is empty', () => {
    expect(
      fromConnectionRow({ ...row, initialization: null }).initialization
    ).toBeUndefined();
  });
});
