import { describe, expect, it } from 'vitest';
import { appendSqlToContents } from '~/core/helpers/append-sql';

describe('appendSqlToContents', () => {
  it('adds SQL after one blank line and selects it', () => {
    const result = appendSqlToContents('SELECT 1;\n\n\n', '  SELECT 2;  ');

    expect(result.contents).toBe('SELECT 1;\n\nSELECT 2;\n');
    expect(
      result.contents.slice(result.selection.from, result.selection.to)
    ).toBe('SELECT 2;');
  });

  it('fills an empty file without leading blank lines', () => {
    const result = appendSqlToContents('  \n', 'SELECT 1');

    expect(result.contents).toBe('SELECT 1\n');
    expect(result.selection).toEqual({ from: 0, to: 8 });
  });
});
