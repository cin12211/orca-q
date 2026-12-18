import { ref, computed, shallowRef, watch, onMounted, type Ref } from 'vue';
import {
  type FileNode,
  type TreePersistenceExtension,
  type TreeSortOptions,
  type TreeSortOrder,
} from '../types';

interface UseTreeNodesProps {
  initExpandedIds?: string[];
  initialData?: Record<string, FileNode>;
  storageKey: string;
  persistenceExtension?: TreePersistenceExtension;
  searchQuery: string;
  autoExpandOnSearch: boolean;
  sort?: TreeSortOptions | null;
  keepRootOrder?: boolean;
}

type ExpandedPersistenceStrategy = {
  load: () => string[] | null;
  save: (expandedNodeIds: string[]) => void;
};

/**
 * One collator for every comparison: `localeCompare` with options builds a
 * new one per call, which made sorting 20k names take ~1 s instead of ~40 ms.
 */
const nameCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

const PIN_RANK = { start: 0, none: 1, end: 2 } as const;

const getPinRank = (node: FileNode | undefined) =>
  PIN_RANK[node?.sortPinned ?? 'none'];

/**
 * Names compared case-insensitively with natural numbers, folders first
 * unless `foldersFirst` is false. Pinned nodes keep their place at the start
 * or end of the list.
 */
export const sortTreeIds = (
  ids: string[],
  nodes: Record<string, FileNode>,
  order: TreeSortOrder | undefined,
  { foldersFirst = true }: { foldersFirst?: boolean } = {}
): string[] => {
  if (!order || ids.length < 2) return ids;
  const direction = order === 'asc' ? 1 : -1;

  return [...ids].sort((leftId, rightId) => {
    const left = nodes[leftId];
    const right = nodes[rightId];
    const pinDelta = getPinRank(left) - getPinRank(right);
    if (pinDelta !== 0) return pinDelta;
    if (!left || !right) return 0;
    if (foldersFirst && left.type !== right.type) {
      return left.type === 'folder' ? -1 : 1;
    }

    return direction * nameCollator.compare(left.name, right.name);
  });
};

/** Whether the sibling list at `level` (root list = 0) is sorted. */
export const isTreeLevelSorted = (
  level: number,
  sort: TreeSortOptions | null | undefined,
  keepRootOrder: boolean
) => {
  if (!sort?.order) return false;
  const sortableLevel = keepRootOrder ? level : level + 1;
  if (sortableLevel < 1) return false;

  return sort.depth === null || sortableLevel <= sort.depth;
};

const normalizeExpandedIds = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) {
    return null;
  }

  return value.filter((id): id is string => typeof id === 'string');
};

/**
 * Owns the node map and folder-expansion state: flattening the tree for
 * virtualization, persisting/restoring expanded ids, and auto-expanding
 * everything while a search query is active (restoring on clear).
 */
export function useTreeNodes(props: UseTreeNodesProps) {
  const nodes = shallowRef<Record<string, FileNode>>({});
  const expandedIds = ref<Set<string>>(new Set(props.initExpandedIds || []));

  const persistenceContext = computed(() => ({
    storageKey: `${props.storageKey}_expanded`,
  }));

  const extensionPersistenceStrategy = computed<ExpandedPersistenceStrategy>(
    () => ({
      load: () => {
        const loadExpandedIds = props.persistenceExtension?.loadExpandedIds;
        if (!loadExpandedIds) {
          return null;
        }

        try {
          const loadedExpandedIds = loadExpandedIds(persistenceContext.value);
          return normalizeExpandedIds(loadedExpandedIds);
        } catch (error) {
          console.error(
            'Failed to load expanded ids from persistence extension',
            error
          );
          return null;
        }
      },
      save: expandedNodeIds => {
        const saveExpandedIds = props.persistenceExtension?.saveExpandedIds;
        if (!saveExpandedIds) {
          return;
        }

        try {
          saveExpandedIds(expandedNodeIds, persistenceContext.value);
        } catch (error) {
          console.error(
            'Failed to save expanded ids using persistence extension',
            error
          );
        }
      },
    })
  );

  const expandedIdsPersistenceStrategy =
    computed<ExpandedPersistenceStrategy | null>(() => {
      if (props.persistenceExtension) {
        return extensionPersistenceStrategy.value;
      }

      return null;
    });

  // Root node IDs (nodes with parentId === null)
  const rootIds = computed(() =>
    Object.values(nodes.value)
      .filter(node => node.parentId === null)
      .map(node => node.id)
  );

  // Bumped on every data change, including in-place (deep) mutations
  const dataVersion = ref(0);

  /**
   * Sorted copy of each sibling list, keyed by the list itself. Expanding or
   * collapsing a folder then reuses earlier sorts instead of sorting every
   * visible list again; a data or sort change starts a new cache.
   */
  const sortedListCache = computed(() => {
    void nodes.value;
    void dataVersion.value;
    void props.sort?.order;
    void props.sort?.foldersFirst;
    void props.sort?.depth;
    void props.keepRootOrder;

    return new WeakMap<string[], string[]>();
  });

  const getOrderedIds = (ids: string[], level: number) => {
    if (!isTreeLevelSorted(level, props.sort, !!props.keepRootOrder)) {
      return ids;
    }

    const cache = sortedListCache.value;
    let ordered = cache.get(ids);

    if (!ordered) {
      ordered = sortTreeIds(ids, nodes.value, props.sort?.order, {
        foldersFirst: props.sort?.foldersFirst ?? true,
      });
      cache.set(ids, ordered);
    }

    return ordered;
  };

  // Flatten the tree based on expansion state
  const visibleNodeIds = computed(() => {
    const result: string[] = [];

    const traverse = (ids: string[], level: number) => {
      for (const id of getOrderedIds(ids, level)) {
        result.push(id);
        const node = nodes.value[id];
        if (
          node?.children &&
          node.children.length > 0 &&
          expandedIds.value.has(id)
        ) {
          traverse(node.children, level + 1);
        }
      }
    };

    traverse(rootIds.value, 0);
    return result;
  });

  const toggleExpansion = (nodeId: string) => {
    if (expandedIds.value.has(nodeId)) {
      expandedIds.value.delete(nodeId);
    } else {
      expandedIds.value.add(nodeId);
    }
    // Trigger reactivity
    expandedIds.value = new Set(expandedIds.value);
  };

  const allFolderIds = computed(() => {
    const result: string[] = [];

    for (const key in nodes.value) {
      const node = nodes.value[key];
      if (node.type === 'folder') {
        result.push(node.id);
      }
    }

    return result;
  });

  const expandAll = () => {
    expandedIds.value = new Set(allFolderIds.value);
  };

  const collapseAll = () => {
    expandedIds.value = new Set();
  };

  const isExpandedAll = computed(() => {
    const folders = allFolderIds.value;
    if (folders.length === 0) return false;

    for (const id of folders) {
      if (!expandedIds.value.has(id)) return false;
    }

    return true;
  });

  // Persistence
  watch(
    () => Array.from(expandedIds.value),
    newVal => {
      if (
        props.autoExpandOnSearch &&
        props.searchQuery &&
        props.searchQuery.trim()
      ) {
        return;
      }
      expandedIdsPersistenceStrategy.value?.save(newVal);
    }
  );

  // Initialization
  onMounted(() => {
    if (props.initialData) {
      nodes.value = props.initialData;
    }

    const persistedExpandedIds = expandedIdsPersistenceStrategy.value?.load();
    if (persistedExpandedIds !== null && persistedExpandedIds !== undefined) {
      expandedIds.value = new Set(persistedExpandedIds);
    }
  });

  // React to external data changes
  watch(
    () => props.initialData,
    newData => {
      if (newData) {
        nodes.value = newData;
        dataVersion.value += 1;
        if (
          props.autoExpandOnSearch &&
          props.searchQuery &&
          props.searchQuery.trim()
        ) {
          expandAll();
        }
      }
    },
    { deep: true }
  );

  // Auto-expand on search and restore expansion on search clear
  const savedExpandedIdsBeforeSearch: Ref<Set<string> | null> = ref(null);

  watch(
    () => props.searchQuery,
    (newQuery, oldQuery) => {
      if (!props.autoExpandOnSearch) {
        return;
      }

      const hasNew = Boolean(newQuery && newQuery.trim());
      const hadOld = Boolean(oldQuery && oldQuery.trim());

      if (hasNew) {
        if (!hadOld) {
          savedExpandedIdsBeforeSearch.value = new Set(expandedIds.value);
        }
        expandAll();
      } else if (hadOld && !hasNew) {
        if (savedExpandedIdsBeforeSearch.value) {
          expandedIds.value = new Set(savedExpandedIdsBeforeSearch.value);
          savedExpandedIdsBeforeSearch.value = null;
        }
      }
    }
  );

  return {
    nodes,
    expandedIds,
    rootIds,
    visibleNodeIds,
    toggleExpansion,
    allFolderIds,
    expandAll,
    collapseAll,
    isExpandedAll,
  };
}
