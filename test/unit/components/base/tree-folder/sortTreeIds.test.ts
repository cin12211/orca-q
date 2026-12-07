import { describe, expect, it } from 'vitest';
import { sortTreeIds } from '~/components/base/tree-folder/hooks/useTreeNodes';
import type { FileNode } from '~/components/base/tree-folder/types';

const node = (id: string, type: FileNode['type'] = 'file'): FileNode => ({
  id,
  parentId: null,
  name: id,
  type,
  depth: 0,
});

const nodes = Object.fromEntries(
  [
    node('table10'),
    node('Beta'),
    node('table2'),
    node('zeta', 'folder'),
    node('alpha', 'folder'),
  ].map(item => [item.id, item])
);
const ids = Object.keys(nodes);

describe('sortTreeIds', () => {
  it('keeps the data order without a sort order', () => {
    expect(sortTreeIds(ids, nodes, null)).toBe(ids);
  });

  it('sorts A to Z, folders first, case-insensitive and natural', () => {
    expect(sortTreeIds(ids, nodes, 'asc')).toEqual([
      'alpha',
      'zeta',
      'Beta',
      'table2',
      'table10',
    ]);
  });

  it('sorts Z to A, folders still first', () => {
    expect(sortTreeIds(ids, nodes, 'desc')).toEqual([
      'zeta',
      'alpha',
      'table10',
      'table2',
      'Beta',
    ]);
  });
});
