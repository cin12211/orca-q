<script setup lang="ts">
import { refDebounced } from '@vueuse/core';
import RedisDeleteKeyDialog from '~/components/modules/redis-workspace/components/RedisDeleteKeyDialog.vue';
import { useRedisWorkspace } from '~/components/modules/redis-workspace/hooks/useRedisWorkspace';
import RedisDBSelector from '~/components/modules/selectors/RedisDBSelector.vue';
import { useTabManagement } from '~/core/composables/useTabManagement';
import { useWorkspaceConnectionRoute } from '~/core/composables/useWorkspaceConnectionRoute';
import { useManagementConnectionStore } from '~/core/stores';
import {
  RedisBrowserViewMode,
  useRedisWorkspaceStore,
} from '~/core/stores/useRedisWorkspaceStore';
import { TabViewType, useTabViewsStore } from '~/core/stores/useTabViewsStore';
import {
  ManagementSidebarHeader,
  ManagementSortButton,
  SidebarSortPanel,
  useSidebarSort,
} from '../shared';
import RedisKeyTree from './components/RedisKeyTree.vue';
import {
  isFolderListingId,
  useRedisKeyListing,
} from './hooks/useRedisKeyListing';

const SEARCH_DEBOUNCE_MS = 300;

const connectionStore = useManagementConnectionStore();
const redisWorkspaceStore = useRedisWorkspaceStore();
const tabViewStore = useTabViewsStore();
const { openRedisTab } = useTabManagement();
const { workspaceId } = useWorkspaceConnectionRoute();
const connection = computed(() => connectionStore.selectedConnection);

const workspace = useRedisWorkspace({
  connection,
});
const {
  session,
  databases,
  loadingKeys,
  selectedDatabaseIndex,
  isDeletingKey,
} = workspace;
const selectedKey = computed(() => session.value?.selectedKey ?? null);
const viewMode = computed({
  get: () => session.value?.viewMode ?? RedisBrowserViewMode.Tree,
  set: (value: RedisBrowserViewMode) => {
    if (!session.value) {
      return;
    }

    session.value.viewMode = value;
  },
});
const redisBrowserViewModes = [
  {
    value: RedisBrowserViewMode.Tree,
    icon: 'hugeicons:workflow-square-02',
    tooltip: 'Tree view',
  },
  {
    value: RedisBrowserViewMode.List,
    icon: 'hugeicons:list-view',
    tooltip: 'List view',
  },
] as const;
const searchQuery = ref('');
const debouncedSearch = refDebounced(searchQuery, SEARCH_DEBOUNCE_MS);
// Clearing the search box applies at once; only typing is debounced.
const effectiveSearch = computed(() =>
  searchQuery.value.trim() ? debouncedSearch.value : ''
);

const keyListing = useRedisKeyListing({
  connection,
  databaseIndex: selectedDatabaseIndex,
  viewMode,
  search: effectiveSearch,
});
const isInitialKeyLoad = computed(() => keyListing.initialLoading.value);
const treePanelRef = useTemplateRef<InstanceType<typeof RedisKeyTree> | null>(
  'treePanelRef'
);
const sort = useSidebarSort(SidebarSortPanel.RedisBrowser, 'asc');

const isTreeExpanded = computed(
  () => treePanelRef.value?.isExpandedAll ?? false
);

const updateDatabaseIndex = async (value: number) => {
  selectedDatabaseIndex.value = value;

  if (session.value) {
    session.value.selectedKey = null;
  }

  // The key list follows the database index by itself.
  await workspace.refreshDatabases();
};

const isRedisBrowserViewMode = (
  value: string | number
): value is RedisBrowserViewMode => {
  if (typeof value !== 'string') {
    return false;
  }

  return Object.values(RedisBrowserViewMode).includes(
    value as RedisBrowserViewMode
  );
};

const updateViewMode = (value: string | number) => {
  if (!isRedisBrowserViewMode(value)) {
    return;
  }

  viewMode.value = value;
};

const onToggleCollapse = () => {
  if (isTreeExpanded.value) {
    treePanelRef.value?.collapseAll();
    return;
  }

  treePanelRef.value?.expandAll();
};

const onRefreshKeys = async () => {
  // Tells this list (and any other open view of this database) to start over.
  await workspace.refreshKeys();
};

const onLoadMore = (listingId: string, options: { manual: boolean }) => {
  if (isFolderListingId(listingId) && keyListing.kind.value !== 'tree') {
    return;
  }

  void keyListing.loadMore(listingId, options);
};

watch(
  () => redisWorkspaceStore.keysChange,
  change => {
    if (
      !change ||
      change.connectionId !== connection.value?.id ||
      change.databaseIndex !== selectedDatabaseIndex.value
    ) {
      return;
    }

    if (change.kind === 'deleted') {
      keyListing.removeKeys(change.keys);
      return;
    }

    keyListing.reload();
  }
);

const openSelectedKey = async (key: string) => {
  await workspace.openKey(key);

  const connectionId = connection.value?.id || 'redis';
  const tabId = `redis-browser-${connectionId}`;

  await openRedisTab({
    id: tabId,
    name: key,
    type: TabViewType.RedisBrowser,
    metadata: {
      type: TabViewType.RedisBrowser,
      databaseIndex: workspace.selectedDatabaseIndex.value,
      keyPattern: workspace.keyPattern.value,
      selectedKey: key,
    },
  });

  // openRedisTab only sets the name on first creation; the tab is reused
  // for every key of this connection, so update it explicitly when an
  // already-open tab switches to a different key.
  await tabViewStore.updateTabName(tabId, key);
};

const openGroupOverview = async (
  prefix: string,
  stats: { keyCount?: number; memoryUsage?: number | null }
) => {
  const connectionId = connection.value?.id || 'redis';
  const tabId = `redis-group-overview-${connectionId}-${prefix}`;

  await openRedisTab({
    id: tabId,
    name: prefix,
    type: TabViewType.RedisGroupOverview,
    icon: 'material-icon-theme:folder-database',
    metadata: {
      type: TabViewType.RedisGroupOverview,
      prefix,
      keyCount: stats.keyCount,
      memoryUsage: stats.memoryUsage,
    },
  });
};

const deleteDialogState = ref<
  | { open: false }
  | { open: true; mode: 'key'; key: string }
  | { open: true; mode: 'group'; prefix: string; keys: string[] }
>({ open: false });

const isPreviewLoadingGroup = ref(false);

const closeDeleteDialog = () => {
  deleteDialogState.value = { open: false };
};

const onDeleteKeyRequest = async (
  key: string,
  options: { immediate: boolean }
) => {
  if (options.immediate) {
    await workspace.deleteKey(key);
    return;
  }

  deleteDialogState.value = { open: true, mode: 'key', key };
};

const onDeleteGroupRequest = async (prefix: string) => {
  deleteDialogState.value = { open: true, mode: 'group', prefix, keys: [] };
  isPreviewLoadingGroup.value = true;

  try {
    const groupKeys = await workspace.previewGroupKeys(prefix);
    const state = deleteDialogState.value;

    // The user may have closed the dialog or opened a different group's
    // dialog while this request was in flight — only apply the result if
    // it's still the same request the dialog is showing.
    if (state.open && state.mode === 'group' && state.prefix === prefix) {
      deleteDialogState.value = {
        open: true,
        mode: 'group',
        prefix,
        keys: groupKeys,
      };
    }
  } finally {
    isPreviewLoadingGroup.value = false;
  }
};

const onConfirmDelete = async (selectedKeys?: string[]) => {
  const state = deleteDialogState.value;

  if (!state.open) {
    return;
  }

  if (state.mode === 'key') {
    await workspace.deleteKey(state.key);
  } else {
    await workspace.deleteKeys(selectedKeys ?? state.keys);
  }

  closeDeleteDialog();
};

const deleteDialogMode = computed(() =>
  deleteDialogState.value.open ? deleteDialogState.value.mode : 'key'
);
const deleteDialogTargetKey = computed(() =>
  deleteDialogState.value.open && deleteDialogState.value.mode === 'key'
    ? deleteDialogState.value.key
    : ''
);
const deleteDialogTargetKeys = computed(() =>
  deleteDialogState.value.open && deleteDialogState.value.mode === 'group'
    ? deleteDialogState.value.keys
    : []
);
</script>

<template>
  <div class="flex flex-col h-full w-full overflow-hidden">
    <ManagementSidebarHeader
      title="Redis Browser"
      :show-connection="true"
      :workspace-id="workspaceId"
      :show-search="true"
      search-placeholder="Search keys..."
      v-model:search="searchQuery"
    >
      <template #details>
        <RedisDBSelector
          :databases="databases"
          :database-index="selectedDatabaseIndex"
          @update:database-index="updateDatabaseIndex"
        />
      </template>

      <template #actions>
        <div class="inline-flex items-center gap-1">
          <ManagementSortButton
            v-model="sort"
            :allow-original="false"
            :tree="viewMode !== RedisBrowserViewMode.List"
          />
          <Tabs :model-value="viewMode" @update:model-value="updateViewMode">
            <TabsList size="xxs" class="w-full">
              <Tooltip v-for="item in redisBrowserViewModes" :key="item.value">
                <TooltipTrigger as-child>
                  <TabsTrigger
                    size="xxs"
                    :value="item.value"
                    :aria-label="item.tooltip"
                    class="font-medium cursor-pointer text-primary/80"
                  >
                    <Icon :name="item.icon" class="size-3!" />
                  </TabsTrigger>
                </TooltipTrigger>
                <TooltipContent>{{ item.tooltip }}</TooltipContent>
              </Tooltip>
            </TabsList>
          </Tabs>
        </div>

        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              v-if="viewMode === RedisBrowserViewMode.Tree"
              size="iconSm"
              variant="ghost"
              @click="onToggleCollapse"
            >
              <Icon
                :name="
                  isTreeExpanded
                    ? 'hugeicons:unfold-less'
                    : 'hugeicons:unfold-more'
                "
                class="size-4! min-w-4"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {{ isTreeExpanded ? 'Collapse All' : 'Expand All' }}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger as-child>
            <Button size="iconSm" variant="ghost" @click="onRefreshKeys">
              <Icon
                name="hugeicons:redo"
                :class="[
                  'size-4! min-w-4',
                  (loadingKeys || isInitialKeyLoad) && 'animate-spin',
                ]"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh Keys</TooltipContent>
        </Tooltip>
      </template>
    </ManagementSidebarHeader>

    <div class="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-3">
      <RedisKeyTree
        ref="treePanelRef"
        :listing="keyListing"
        :selected-key="selectedKey"
        :loading="isInitialKeyLoad"
        :search-query="effectiveSearch"
        :view-mode="viewMode"
        :sort="sort"
        @load-more="onLoadMore"
        @select="openSelectedKey"
        @delete-key="onDeleteKeyRequest"
        @delete-group="onDeleteGroupRequest"
        @open-group="openGroupOverview"
      />
    </div>

    <RedisDeleteKeyDialog
      :open="deleteDialogState.open"
      :mode="deleteDialogMode"
      :target-key="deleteDialogTargetKey"
      :target-keys="deleteDialogTargetKeys"
      :loading="isDeletingKey"
      :preview-loading="isPreviewLoadingGroup"
      @update:open="value => !value && !isDeletingKey && closeDeleteDialog()"
      @confirm="onConfirmDelete"
    />
  </div>
</template>
