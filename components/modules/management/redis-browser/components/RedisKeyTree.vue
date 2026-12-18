<script setup lang="ts">
import BaseContextMenu from '~/components/base/context-menu/BaseContextMenu.vue';
import FileTree from '~/components/base/tree-folder/FileTree.vue';
import type {
  FileNode,
  TreeSortOptions,
} from '~/components/base/tree-folder/types';
import { formatBytes } from '~/core/helpers/bytes-formatter';
import { RedisBrowserViewMode } from '~/core/stores/useRedisWorkspaceStore';
import type { useRedisKeyListing } from '../hooks/useRedisKeyListing';
import { useRedisTreeContextMenu } from '../hooks/useRedisTreeContextMenu';
import {
  GROUP_NODE_PREFIX,
  getKeyNodeId,
  useRedisTreeData,
  type RedisMoreLoadState,
  type RedisTreeNodeData,
} from '../hooks/useRedisTreeData';
import RedisKeyTreeLoadMore from './RedisKeyTreeLoadMore.vue';

type RedisKeyListingState = Pick<
  ReturnType<typeof useRedisKeyListing>,
  | 'kind'
  | 'version'
  | 'activeListingId'
  | 'activeListing'
  | 'totalKeys'
  | 'getListings'
>;

const props = withDefaults(
  defineProps<{
    listing: RedisKeyListingState;
    selectedKey?: string | null;
    loading?: boolean;
    searchQuery?: string;
    viewMode?: RedisBrowserViewMode;
    sort?: TreeSortOptions | null;
  }>(),
  {
    selectedKey: null,
    loading: false,
    searchQuery: '',
    viewMode: RedisBrowserViewMode.Tree,
    sort: () => ({ order: 'asc', foldersFirst: true, depth: null }),
  }
);

const emit = defineEmits<{
  (e: 'select', key: string): void;
  (e: 'delete-key', key: string, options: { immediate: boolean }): void;
  (e: 'delete-group', prefix: string): void;
  (
    e: 'open-group',
    prefix: string,
    stats: { keyCount?: number; memoryUsage?: number | null }
  ): void;
  (e: 'load-more', listingId: string, options: { manual: boolean }): void;
}>();

const fileTreeRef = useTemplateRef<typeof FileTree | null>('fileTreeRef');
const flatTreeRef = useTemplateRef<typeof FileTree | null>('flatTreeRef');

const viewModeRef = toRef(props, 'viewMode');
const sortRef = toRef(props, 'sort');

// The key listing does the sorting, so FileTree gets no `sort` of its own
const { fileTreeData, flatFileTreeData, hasRows, visibleKeyCount } =
  useRedisTreeData(props.listing, viewModeRef, sortRef);

const isSearching = computed(() => props.listing.kind.value === 'search');

const activeListing = computed(() => props.listing.activeListing.value);

const formatCount = (value: number) => value.toLocaleString('en-US');

const summary = computed(() => {
  const listing = activeListing.value;

  if (!listing?.started) {
    return '';
  }

  const totalKeys = props.listing.totalKeys.value;
  const loaded = formatCount(visibleKeyCount.value);

  if (isSearching.value) {
    const scanned =
      totalKeys !== null
        ? `${formatCount(Math.min(listing.scanned, totalKeys))} of ${formatCount(totalKeys)}`
        : formatCount(listing.scanned);

    return listing.done
      ? `${formatCount(listing.keys.size)} matches · searched all keys`
      : `${formatCount(listing.keys.size)} matches so far · scanned ${scanned}`;
  }

  return totalKeys !== null
    ? `${loaded} of ${formatCount(totalKeys)} keys loaded`
    : `${loaded} keys loaded`;
});

const isEmpty = computed(
  () => !!activeListing.value?.done && !hasRows.value && !props.loading
);

const formatTtl = (ttl: number | undefined) => {
  if (ttl === undefined || ttl < 0) {
    return 'persisted';
  }

  if (ttl < 60) {
    return `${ttl}s`;
  }

  if (ttl < 3600) {
    return `${Math.floor(ttl / 60)}m`;
  }

  if (ttl < 86400) {
    return `${Math.floor(ttl / 3600)}h`;
  }

  return `${Math.floor(ttl / 86400)}d`;
};

const getRedisNodeData = (
  node: FileNode<Record<string, unknown>> | undefined
): RedisTreeNodeData | null => {
  if (!node?.data || typeof node.data.kind !== 'string') {
    return null;
  }

  return node.data as RedisTreeNodeData;
};

const getNodeMeta = (
  node: FileNode<Record<string, unknown>> | undefined
): Array<{ label: string; title: string }> => {
  const data = getRedisNodeData(node);

  if (!data || data.kind === 'more') {
    return [];
  }

  if (data.kind === 'group') {
    const labels: Array<{ label: string; title: string }> = [];

    if (typeof data.keyCount === 'number') {
      const count = `${formatCount(data.keyCount)}${data.keyCountComplete ? '' : '+'}`;

      labels.push({
        label: `${count} keys`,
        title: data.keyCountComplete
          ? `Total keys: ${count}`
          : `At least ${formatCount(data.keyCount)} keys (still counting)`,
      });
    }

    const memoryLabel =
      data.memoryUsage === null || data.memoryUsage === undefined
        ? null
        : formatBytes(data.memoryUsage);

    if (memoryLabel) {
      labels.push({
        label: memoryLabel,
        title: `Approx. size: ${memoryLabel}`,
      });
    }

    return labels;
  }

  const labels: Array<{ label: string; title: string }> = [];

  if (data.memoryUsageHuman) {
    labels.push({
      label: data.memoryUsageHuman,
      title: `Size: ${data.memoryUsageHuman}`,
    });
  }

  labels.push({
    label: `ttl ${formatTtl(data.ttl)}`,
    title:
      data.ttl !== undefined && data.ttl >= 0
        ? `Expires in ${Math.max(data.ttl, 0)} seconds`
        : 'No expiration',
  });

  return labels;
};

const resolveNode = (nodeId: string): RedisTreeNodeData | null => {
  const source =
    props.viewMode === RedisBrowserViewMode.Tree
      ? fileTreeData.value
      : flatFileTreeData.value;

  return getRedisNodeData(source[nodeId]);
};

const { contextMenuItems, onRightClickItem, onClearContextMenu } =
  useRedisTreeContextMenu({
    resolveNode,
    onDeleteKey: key => emit('delete-key', key, { immediate: false }),
    onDeleteGroup: prefix => emit('delete-group', prefix),
  });

const getGroupPrefix = (nodeId: string) =>
  nodeId.startsWith(GROUP_NODE_PREFIX)
    ? nodeId.slice(GROUP_NODE_PREFIX.length)
    : nodeId;

const getMoreLoadState = (
  node: FileNode<Record<string, unknown>> | undefined
): RedisMoreLoadState => getRedisNodeData(node)?.loadState ?? 'idle';

const onAutoLoadMore = (listingId: string) => {
  emit('load-more', listingId, { manual: false });
};

/** A click on a "load more" row retries after an error or a pause. */
const handleMoreClick = (data: RedisTreeNodeData | null) => {
  if (data?.kind === 'more' && data.listingId) {
    emit('load-more', data.listingId, { manual: true });
    return true;
  }

  return false;
};

const handleTreeDelete = (nodeId: string, event: KeyboardEvent) => {
  const data = resolveNode(nodeId);

  if (!data) {
    return;
  }

  if (data.kind === 'key' && data.redisKey) {
    emit('delete-key', data.redisKey, {
      immediate: event.metaKey || event.ctrlKey,
    });
    return;
  }

  if (data.kind === 'group') {
    emit('delete-group', getGroupPrefix(nodeId));
  }
};

const isLocalSelection = ref(false);

const handleListClick = (nodeId: string) => {
  const node = flatFileTreeData.value[nodeId];
  const redisKey = node?.data?.redisKey;

  if (handleMoreClick(getRedisNodeData(node))) {
    return;
  }

  if (node?.data?.kind === 'key' && redisKey) {
    isLocalSelection.value = true;
    emit('select', redisKey);
  }
};

const handleTreeClick = (nodeId: string) => {
  const node = fileTreeData.value[nodeId];
  const data = getRedisNodeData(node);

  if (handleMoreClick(data)) {
    return;
  }

  if (data?.kind === 'key' && data.redisKey) {
    isLocalSelection.value = true;
    emit('select', data.redisKey);
    return;
  }

  if (data?.kind === 'group') {
    emit('open-group', getGroupPrefix(nodeId), {
      // A count that is still growing would be shown as the total.
      keyCount: data.keyCountComplete ? data.keyCount : undefined,
      memoryUsage: data.memoryUsage,
    });
  }
};

const focusSelectedKey = (selectedKey: string | null) => {
  const activeRef =
    props.viewMode === RedisBrowserViewMode.Tree
      ? fileTreeRef.value
      : flatTreeRef.value;

  if (!activeRef) {
    return;
  }

  if (!selectedKey) {
    activeRef.clearSelection();
    return;
  }

  activeRef.focusItem(getKeyNodeId(selectedKey));
};

watch(
  () => props.selectedKey,
  selectedKey => {
    if (isLocalSelection.value) {
      isLocalSelection.value = false;
      return;
    }

    focusSelectedKey(selectedKey);
  },
  { flush: 'post', immediate: true }
);

onActivated(() => {
  if (props.selectedKey) {
    focusSelectedKey(props.selectedKey);
  }
});

const collapseAll = () => {
  fileTreeRef.value?.collapseAll();
};

const expandAll = () => {
  fileTreeRef.value?.expandAll();
};

const isExpandedAll = computed(() => fileTreeRef.value?.isExpandedAll ?? false);

defineExpose({
  collapseAll,
  expandAll,
  isExpandedAll,
});
</script>

<template>
  <div class="relative flex h-full flex-1 flex-col overflow-hidden">
    <LoadingOverlay :visible="loading" />

    <div v-if="isEmpty" class="flex min-h-0 flex-1 items-center justify-center">
      <BaseEmpty
        title="No keys found"
        :desc="
          isSearching
            ? 'No keys match this search in the selected database.'
            : 'This database has no keys.'
        "
      />
    </div>

    <BaseContextMenu
      v-else
      :context-menu-items="contextMenuItems"
      @on-clear-context-menu="onClearContextMenu"
    >
      <div
        v-if="props.viewMode === RedisBrowserViewMode.Tree"
        class="min-h-0 flex-1"
      >
        <FileTree
          ref="fileTreeRef"
          class="h-full"
          :initial-data="fileTreeData"
          storage-key="redis-key-tree-lazy"
          :search-query="isSearching ? props.searchQuery : ''"
          :allow-drag-and-drop="false"
          :delay-focus="0"
          @click="handleTreeClick"
          @contextmenu="onRightClickItem"
          @delete="handleTreeDelete"
        >
          <template #meta="{ node }">
            <RedisKeyTreeLoadMore
              v-if="node.data?.kind === 'more'"
              :key="node.id"
              :listing-id="String(node.data.listingId)"
              :load-state="getMoreLoadState(node)"
              @load="onAutoLoadMore"
            />
          </template>
          <template #actions="{ node }">
            <div
              class="flex items-center gap-1.5 text-xxs text-muted-foreground"
            >
              <span
                v-for="meta in getNodeMeta(node)"
                :key="`${node.id}-${meta.label}`"
                class="truncate"
                :title="meta.title"
              >
                {{ meta.label }}
              </span>
            </div>
          </template>
        </FileTree>
      </div>

      <div v-else class="min-h-0 flex-1">
        <FileTree
          ref="flatTreeRef"
          class="h-full"
          :init-expanded-ids="[]"
          :initial-data="flatFileTreeData"
          storage-key="redis-key-list"
          :allow-drag-and-drop="false"
          :delay-focus="0"
          @click="handleListClick"
          @contextmenu="onRightClickItem"
          @delete="handleTreeDelete"
        >
          <template #meta="{ node }">
            <RedisKeyTreeLoadMore
              v-if="node.data?.kind === 'more'"
              :key="node.id"
              :listing-id="String(node.data.listingId)"
              :load-state="getMoreLoadState(node)"
              @load="onAutoLoadMore"
            />
          </template>
          <template #actions="{ node }">
            <div
              class="flex items-center gap-1.5 text-xxs text-muted-foreground"
            >
              <span
                v-for="meta in getNodeMeta(node)"
                :key="`${node.id}-${meta.label}`"
                class="truncate"
                :title="meta.title"
              >
                {{ meta.label }}
              </span>
            </div>
          </template>
        </FileTree>
      </div>
    </BaseContextMenu>

    <div
      v-if="summary"
      class="shrink-0 truncate border-t px-2 pt-1 text-xxs text-muted-foreground"
      :title="summary"
    >
      {{ summary }}
    </div>
  </div>
</template>
