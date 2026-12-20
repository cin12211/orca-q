export interface FileNode<T extends object = Record<string, unknown>> {
  id: string;
  parentId: string | null;
  name: string;
  type: 'file' | 'folder';
  depth: number;
  children?: string[]; // IDs of children
  iconOpen?: string;
  iconClose?: string;
  iconClass?: string;
  /** Keeps the node at the start or end of its siblings whatever the sort (e.g. a "load more" row). */
  sortPinned?: 'start' | 'end';
  data?: T;
}

export interface DragData<T extends object = Record<string, unknown>> {
  nodeId: string;
  node: FileNode<T>;
  selectedNodeIds?: string[]; // For multi-select drag
}

/** Alphabetical order applied to siblings; null keeps the data order. */
export type TreeSortOrder = 'asc' | 'desc' | null;

/** How a tree sorts its siblings. */
export interface TreeSortOptions {
  order: TreeSortOrder;
  /** Folders before files in every sorted list. */
  foldersFirst: boolean;
  /**
   * How many levels are sorted, counted from the first sortable level
   * (the root, or its children when root order is kept). null sorts all;
   * deeper levels keep the data order.
   */
  depth: number | null;
}

export type DropPosition = 'before' | 'after' | 'inside';

export interface DropIndicator {
  nodeId: string;
  position: DropPosition;
}

export interface TreePersistenceContext {
  storageKey: string;
}

export interface TreePersistenceExtension {
  loadExpandedIds?: (
    context: TreePersistenceContext
  ) => string[] | null | undefined;
  saveExpandedIds?: (
    expandedIds: string[],
    context: TreePersistenceContext
  ) => void;
  clearExpandedIds?: (context: TreePersistenceContext) => void;
}
