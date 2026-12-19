import type {
  TreeSortOptions,
  TreeSortOrder,
} from '~/components/base/tree-folder/types';

/** Deepest level the "first N levels" choice accepts. */
export const SIDEBAR_SORT_MAX_DEPTH = 20;

const isSortOrder = (value: unknown): value is TreeSortOrder =>
  value === 'asc' || value === 'desc' || value === null;

/**
 * Reads one panel's stored sort. Older versions stored only the order
 * ('asc' | 'desc' | null), which reads as that order on every level.
 */
export const normalizeSidebarSort = (
  stored: unknown,
  defaultOrder: TreeSortOrder
): TreeSortOptions => {
  const fallback: TreeSortOptions = {
    order: defaultOrder,
    foldersFirst: true,
    depth: null,
  };

  if (stored === undefined) {
    return fallback;
  }

  if (isSortOrder(stored)) {
    return { ...fallback, order: stored };
  }

  if (!stored || typeof stored !== 'object') {
    return fallback;
  }

  const value = stored as Partial<Record<keyof TreeSortOptions, unknown>>;
  const depth =
    typeof value.depth === 'number' && Number.isFinite(value.depth)
      ? Math.min(Math.max(Math.round(value.depth), 1), SIDEBAR_SORT_MAX_DEPTH)
      : null;

  return {
    order: isSortOrder(value.order) ? value.order : defaultOrder,
    foldersFirst:
      typeof value.foldersFirst === 'boolean' ? value.foldersFirst : true,
    depth,
  };
};
