import type { ColumnMetadata } from 'tedious';
import { describe, expect, it } from 'vitest';
import { normalizeMssqlColumnValue } from '~/server/infrastructure/driver/mssql.adapter';

const column = (name: string) =>
  ({ type: { name } }) as unknown as ColumnMetadata;

describe('normalizeMssqlColumnValue', () => {
  const bytes = Buffer.from([0xde, 0xad, 0xbe, 0xef]);

  it.each(['Binary', 'VarBinary', 'Image'])(
    'keeps %s values as a Buffer so the grid edits them as binary',
    type => {
      expect(normalizeMssqlColumnValue(bytes, column(type))).toBe(bytes);
    }
  );

  it.each(['UDT', 'Geometry', 'Geography'])(
    'shows other bytes (%s) as an SSMS-style hex string',
    type => {
      expect(normalizeMssqlColumnValue(bytes, column(type))).toBe('0xDEADBEEF');
    }
  );

  it('shows bytes as hex when the column type is unknown', () => {
    expect(normalizeMssqlColumnValue(bytes)).toBe('0xDEADBEEF');
  });

  it('leaves non-Buffer values alone', () => {
    expect(normalizeMssqlColumnValue('x', column('NVarChar'))).toBe('x');
    expect(normalizeMssqlColumnValue(null, column('VarBinary'))).toBeNull();
  });
});
