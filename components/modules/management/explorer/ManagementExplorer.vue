<script setup lang="ts">
import ManagementExplorerTree from '~/components/modules/management/explorer/components/ManagementExplorerTree.vue';
import { useManagementExplorerTree } from '~/components/modules/management/explorer/hooks/useManagementExplorerTree';
import { TabViewType } from '~/core/stores/useTabViewsStore';
import { useTabViewsStore } from '~/core/stores/useTabViewsStore';
import {
  ManagementSidebarHeader,
  ManagementSortButton,
  SidebarSortPanel,
  useSidebarSortOrder,
} from '../shared';

const tabViewStore = useTabViewsStore();
const sortOrder = useSidebarSortOrder(SidebarSortPanel.Explorer);

const treePanelRef = useTemplateRef<InstanceType<
  typeof ManagementExplorerTree
> | null>('treePanelRef');

const {
  contextMenuItems,
  explorerStorageKey,
  mappedExplorerFileTreeData,
  onAddFile,
  onAddFolder,
  onCancelEditNode,
  onClearContextMenu,
  onClickNode,
  isExpandedAll,
  onToggleCollapseExplorer,
  onMoveNode,
  onRenameFile,
  onSelectNode,
  onTreeContextMenu,
  debouncedSearch,
  searchInput,
  validateRename,
} = useManagementExplorerTree({
  startEditingNode: nodeId => treePanelRef.value?.startEditing(nodeId),
  focusNode: (nodeId: string) => treePanelRef.value?.focusItem(nodeId),
  collapseAll: () => treePanelRef.value?.collapseAll(),
  expandAll: () => treePanelRef.value?.expandAll(),
  isExpandedAll: computed(() => treePanelRef.value?.isExpandedAll ?? false),
});

watch(
  () => tabViewStore.activeTab,
  activeTab => {
    if (!activeTab) {
      treePanelRef.value?.clearSelection();
      return;
    }

    if (treePanelRef.value?.isMouseInside) return;

    if (activeTab?.type === TabViewType.CodeQuery) {
      const nodeId = activeTab.metadata?.treeNodeId;

      if (typeof nodeId === 'string') {
        treePanelRef.value?.focusItem(nodeId);
      }
    }
  },
  { flush: 'post', immediate: true }
);
</script>

<template>
  <div class="flex flex-col h-full w-full overflow-y-auto">
    <ManagementSidebarHeader
      v-model:search="searchInput"
      title="Explorer"
      :show-search="true"
    >
      <template #actions>
        <ManagementSortButton v-model="sortOrder" />
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              size="iconSm"
              variant="ghost"
              data-testid="explorer-new-file"
              @click="onAddFile"
            >
              <Icon name="hugeicons:file-add" class="size-4! min-w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent> New File </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              size="iconSm"
              variant="ghost"
              data-testid="explorer-new-folder"
              @click="onAddFolder"
            >
              <Icon name="hugeicons:folder-add" class="size-4! min-w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent> New Folder </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              size="iconSm"
              variant="ghost"
              @click="onToggleCollapseExplorer"
            >
              <Icon
                :name="
                  isExpandedAll
                    ? 'hugeicons:unfold-less'
                    : 'hugeicons:unfold-more'
                "
                class="size-4! min-w-4"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {{ isExpandedAll ? 'Collapse All' : 'Expand All' }}
          </TooltipContent>
        </Tooltip>
      </template>
    </ManagementSidebarHeader>

    <BaseEmpty
      v-if="Object.keys(mappedExplorerFileTreeData).length === 0"
      title="No files found"
      desc="Create your first file or folder to get started."
    >
      <div class="flex gap-2 justify-center">
        <Button size="xs" variant="outline" @click="onAddFile">
          <Icon name="hugeicons:file-add" />
          New File
        </Button>
        <Button size="xs" variant="outline" @click="onAddFolder">
          <Icon name="hugeicons:folder-add" />
          New Folder
        </Button>
      </div>
    </BaseEmpty>

    <ManagementExplorerTree
      :sort-order="sortOrder"
      v-else
      ref="treePanelRef"
      :tree-data="mappedExplorerFileTreeData"
      :storage-key="explorerStorageKey"
      :search-query="debouncedSearch"
      :context-menu-items="contextMenuItems"
      :validate-rename="validateRename"
      @click-node="onClickNode"
      @select-node="onSelectNode"
      @rename-node="onRenameFile"
      @cancel-rename="onCancelEditNode"
      @context-node="onTreeContextMenu"
      @move-node="onMoveNode"
      @clear-context-menu="onClearContextMenu"
    />
  </div>
</template>
