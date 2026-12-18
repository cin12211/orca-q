import { describe, expect, it } from 'vitest';
import {
  SIDEBAR_SORT_MAX_DEPTH,
  normalizeSidebarSort,
} from '~/components/modules/management/shared/utils/sidebarSort';

describe('normalizeSidebarSort', () => {
  it('uses the panel default when nothing is stored', () => {
    expect(normalizeSidebarSort(undefined, 'asc')).toEqual({
      order: 'asc',
      foldersFirst: true,
      depth: null,
    });
  });

  it('reads the older order-only value on every level', () => {
    expect(normalizeSidebarSort('desc', null)).toEqual({
      order: 'desc',
      foldersFirst: true,
      depth: null,
    });
    expect(normalizeSidebarSort(null, 'asc').order).toBeNull();
  });

  it('keeps stored options and clamps the depth', () => {
    expect(
      normalizeSidebarSort(
        { order: 'asc', foldersFirst: false, depth: 2 },
        null
      )
    ).toEqual({ order: 'asc', foldersFirst: false, depth: 2 });
    expect(normalizeSidebarSort({ order: 'asc', depth: 0 }, null).depth).toBe(
      1
    );
    expect(normalizeSidebarSort({ order: 'asc', depth: 999 }, null).depth).toBe(
      SIDEBAR_SORT_MAX_DEPTH
    );
  });

  it('falls back on broken values', () => {
    expect(normalizeSidebarSort({ order: 'up', depth: 'x' }, 'asc')).toEqual({
      order: 'asc',
      foldersFirst: true,
      depth: null,
    });
    expect(normalizeSidebarSort(42, null).order).toBeNull();
  });
});
