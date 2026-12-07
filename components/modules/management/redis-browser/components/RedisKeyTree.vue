<script setup lang="ts">
import BaseContextMenu from '~/components/base/context-menu/BaseContextMenu.vue';
import FileTree from '~/components/base/tree-folder/FileTree.vue';
import type {
  FileNode,
  TreeSortOrder,
} from '~/components/base/tree-folder/types';
import { formatBytes } from '~/core/helpers/bytes-formatter';
import { RedisBrowserViewMode } from '~/core/stores/useRedisWorkspaceStore';
import type { RedisKeyListItem } from '~/core/types/redis-workspace.types';
import { useRedisTreeContextMenu } from '../hooks/useRedisTreeContextMenu';
import {
  useRedisTreeData,
  type RedisTreeNodeData,
} from '../hooks/useRedisTreeData';

const props = withDefaults(
  defineProps<{
    keys: RedisKeyListItem[];
    selectedKey?: string | null;
    loading?: boolean;
    searchQuery?: string;
    viewMode?: RedisBrowserViewMode;
    sortOrder?: TreeSortOrder;
  }>(),
  {
    selectedKey: null,
    loading: false,
    searchQuery: '',
    viewMode: RedisBrowserViewMode.Tree,
    sortOrder: 'asc',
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
}>();

const fileTreeRef = useTemplateRef<typeof FileTree | null>('fileTreeRef');
const flatTreeRef = useTemplateRef<typeof FileTree | null>('flatTreeRef');

const searchQueryRef = toRef(props, 'searchQuery');
const keysRef = toRef(props, 'keys');

const { fileTreeData, flatFileTreeData, defaultFolderOpenIds, visibleKeys } =
  useRedisTreeData(keysRef, searchQueryRef);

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

  if (!data) {
    return [];
  }

  if (data.kind === 'group') {
    const labels: Array<{ label: string; title: string }> = [];

    if (typeof data.keyCount === 'number') {
      labels.push({
        label: `${data.keyCount} keys`,
        title: `Total keys: ${data.keyCount}`,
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
  nodeId.startsWith('redis-group:')
    ? nodeId.slice('redis-group:'.length)
    : nodeId;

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

  if (node?.data?.kind === 'key' && redisKey) {
    isLocalSelection.value = true;
    emit('select', redisKey);
  }
};

const handleTreeClick = (nodeId: string) => {
  const node = fileTreeData.value[nodeId];
  const data = getRedisNodeData(node);

  if (data?.kind === 'key' && data.redisKey) {
    isLocalSelection.value = true;
    emit('select', data.redisKey);
    return;
  }

  if (data?.kind === 'group') {
    emit('open-group', getGroupPrefix(nodeId), {
      keyCount: data.keyCount,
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

  activeRef.focusItem(`redis-key:${selectedKey}`);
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
  <div class="relative h-full flex-1 overflow-hidden">
    <LoadingOverlay :visible="loading" />

    <div
      v-if="visibleKeys.length === 0"
      class="flex h-full items-center justify-center"
    >
      <BaseEmpty
        title="No keys found"
        desc="No keys matched the current filter. Try adjusting the search or key pattern."
      />
    </div>

    <BaseContextMenu
      v-else
      :context-menu-items="contextMenuItems"
      @on-clear-context-menu="onClearContextMenu"
    >
      <div v-if="props.viewMode === RedisBrowserViewMode.Tree" class="h-full">
        <FileTree
          ref="fileTreeRef"
          :init-expanded-ids="defaultFolderOpenIds"
          :initial-data="fileTreeData"
          storage-key="redis-key-tree"
          :search-query="props.searchQuery"
          :allow-drag-and-drop="false"
          :sort-order="props.sortOrder"
          :delay-focus="0"
          @click="handleTreeClick"
          @contextmenu="onRightClickItem"
          @delete="handleTreeDelete"
        >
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

      <div v-else class="h-full">
        <FileTree
          ref="flatTreeRef"
          :init-expanded-ids="[]"
          :initial-data="flatFileTreeData"
          storage-key="redis-key-list"
          :allow-drag-and-drop="false"
          :sort-order="props.sortOrder"
          :delay-focus="0"
          @click="handleListClick"
          @contextmenu="onRightClickItem"
          @delete="handleTreeDelete"
        >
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
  </div>
</template>
