import { describe, expect, it } from 'vitest';
import {
  applyQueryFileEdit,
  ensureSqlExtension,
  normalizeVariables,
} from '~/components/modules/agent/utils/queryFileEdits';
import {
  assertActionWorkspace,
  assertItemInWorkspace,
} from '~/components/modules/agent/utils/queryFileScope';

const file = { id: 'f1', title: 'a.sql', isFolder: false, workspaceId: 'ws-1' };
const folder = {
  id: 'd1',
  title: 'reports',
  isFolder: true,
  workspaceId: 'ws-1',
};

describe('query file workspace guard', () => {
  it('lets an action of the open workspace through', () => {
    expect(() => assertActionWorkspace('ws-1', 'ws-1')).not.toThrow();
  });

  it('refuses an action for another workspace, or with none open', () => {
    expect(() => assertActionWorkspace('ws-2', 'ws-1')).toThrow(
      /another workspace/
    );
    expect(() => assertActionWorkspace('ws-1', '')).toThrow();
    expect(() => assertActionWorkspace(undefined, 'ws-1')).toThrow();
  });

  it('reads an item of another workspace as missing, without its name', () => {
    const other = { ...file, title: 'secret.sql', workspaceId: 'ws-2' };
    expect(() =>
      assertItemInWorkspace(other, { id: 'f1', workspaceId: 'ws-1' })
    ).toThrow('No query file or folder with id "f1" in this workspace.');
    try {
      assertItemInWorkspace(other, { id: 'f1', workspaceId: 'ws-1' });
    } catch (error) {
      expect((error as Error).message).not.toContain('secret');
    }
  });

  it('reports a missing id', () => {
    expect(() =>
      assertItemInWorkspace(null, {
        id: 'x',
        workspaceId: 'ws-1',
        kind: 'file',
      })
    ).toThrow('No query file with id "x"');
  });

  it('checks a file is a file and a folder is a folder', () => {
    expect(
      assertItemInWorkspace(file, {
        id: 'f1',
        workspaceId: 'ws-1',
        kind: 'file',
      })
    ).toBe(file);
    expect(() =>
      assertItemInWorkspace(folder, {
        id: 'd1',
        workspaceId: 'ws-1',
        kind: 'file',
      })
    ).toThrow(/is a folder/);
    expect(() =>
      assertItemInWorkspace(file, {
        id: 'f1',
        workspaceId: 'ws-1',
        kind: 'folder',
      })
    ).toThrow(/is a file/);
  });
});

describe('query file edits', () => {
  const sql = 'SELECT 1;\nSELECT * FROM users;\n';

  it('replaces the whole file', () => {
    expect(applyQueryFileEdit(sql, { content: 'SELECT 2;' })).toBe('SELECT 2;');
  });

  it('replaces one exact piece', () => {
    expect(
      applyQueryFileEdit(sql, { find: 'FROM users', replace: 'FROM orders' })
    ).toBe('SELECT 1;\nSELECT * FROM orders;\n');
  });

  it('refuses a piece that is missing or not unique', () => {
    expect(() =>
      applyQueryFileEdit(sql, { find: 'FROM nope', replace: '' })
    ).toThrow(/not found/);
    expect(() =>
      applyQueryFileEdit(sql, { find: 'SELECT', replace: 'x' })
    ).toThrow(/more than once/);
  });

  it('adds .sql to a name without an extension', () => {
    expect(ensureSqlExtension(' report ')).toBe('report.sql');
    expect(ensureSqlExtension('notes.txt')).toBe('notes.txt');
    expect(() => ensureSqlExtension('  ')).toThrow();
  });

  it('keeps variables a JSON object', () => {
    expect(normalizeVariables('{"id":1}')).toBe('{\n  "id": 1\n}');
    expect(normalizeVariables('')).toBe('');
    expect(() => normalizeVariables('[1]')).toThrow(/JSON object/);
    expect(() => normalizeVariables('{oops')).toThrow(/JSON object/);
  });
});
