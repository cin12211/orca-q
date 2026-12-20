import { describe, expect, it } from 'vitest';
import {
  isTreeLevelSorted,
  sortTreeIds,
} from '~/components/base/tree-folder/hooks/useTreeNodes';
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

describe('sortTreeIds options', () => {
  it('mixes folders and files when foldersFirst is off', () => {
    expect(sortTreeIds(ids, nodes, 'asc', { foldersFirst: false })).toEqual([
      'alpha',
      'Beta',
      'table2',
      'table10',
      'zeta',
    ]);
  });

  it('keeps pinned rows at the start or end whatever the order', () => {
    const pinned: Record<string, FileNode> = {
      ...nodes,
      more: { ...node('Loading more…'), id: 'more', sortPinned: 'end' },
      top: { ...node('zzz top'), id: 'top', sortPinned: 'start' },
    };
    const list = ['more', ...ids, 'top'];

    for (const order of ['asc', 'desc'] as const) {
      const sorted = sortTreeIds(list, pinned, order);
      expect(sorted[0]).toBe('top');
      expect(sorted[sorted.length - 1]).toBe('more');
    }
  });
});

describe('isTreeLevelSorted', () => {
  const sort = (depth: number | null) => ({
    order: 'asc' as const,
    foldersFirst: true,
    depth,
  });

  it('sorts nothing without an order', () => {
    expect(
      isTreeLevelSorted(
        0,
        { order: null, foldersFirst: true, depth: null },
        false
      )
    ).toBe(false);
    expect(isTreeLevelSorted(0, null, false)).toBe(false);
  });

  it('sorts every level when depth is null', () => {
    expect(
      [0, 1, 5].map(level => isTreeLevelSorted(level, sort(null), false))
    ).toEqual([true, true, true]);
  });

  it('counts levels from the root list', () => {
    expect(
      [0, 1, 2].map(level => isTreeLevelSorted(level, sort(2), false))
    ).toEqual([true, true, false]);
  });

  it('counts levels from the root children when root order is kept', () => {
    expect(
      [0, 1, 2].map(level => isTreeLevelSorted(level, sort(1), true))
    ).toEqual([false, true, false]);
  });
});
