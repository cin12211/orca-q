<script setup lang="ts">
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import BaseContextMenu from '~/components/base/context-menu/BaseContextMenu.vue';
import ConnectionSelector from '~/components/modules/selectors/ConnectionSelector.vue';
import { useSettingsModal } from '~/core/contexts/useSettingsModal';
import type { AiProject } from '~/core/types/ai.types';
import AgentProjectDialog from './components/AgentProjectDialog.vue';
import AgentProjectItem from './components/AgentProjectItem.vue';
import AgentThreadItem from './components/AgentThreadItem.vue';
import { AGENT_THREAD_DRAG_TYPE } from './constants';
import {
  ALL_CONNECTIONS,
  useManagementAgentSidebar,
} from './hooks/useManagementAgentSidebar';

const { openSettings } = useSettingsModal();

const {
  workspaceId,
  searchInput,
  connectionFilter,
  connectionOptions,
  historyRows,
  projectRows,
  contextMenuItems,
  editingThreadId,
  projectDialog,
  projectToDelete,
  isDeleteDialogOpen,
  isRunning,
  isActive,
  toggleProject,
  threadCountOf,
  onNewChat,
  onNewChatInProject,
  onOpenThread,
  onRenameThread,
  onDeleteThread,
  onMoveThread,
  openCreateProject,
  openProjectSettings,
  askDeleteProject,
  confirmDeleteProject,
  onThreadContextMenu,
  onProjectContextMenu,
  onClearContextMenu,
} = useManagementAgentSidebar();

const isHistoryDropTarget = ref(false);

const onHistoryDragOver = (event: DragEvent) => {
  if (!event.dataTransfer?.types.includes(AGENT_THREAD_DRAG_TYPE)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  isHistoryDropTarget.value = true;
};

const onHistoryDrop = (event: DragEvent) => {
  isHistoryDropTarget.value = false;
  const threadId = event.dataTransfer?.getData(AGENT_THREAD_DRAG_TYPE);
  if (!threadId) return;
  event.preventDefault();
  void onMoveThread(threadId, null);
};

const onDeleteFromDialog = (project: AiProject) => {
  projectDialog.open = false;
  askDeleteProject(project);
};
</script>

<template>
  <div class="flex h-full w-full flex-col overflow-hidden">
    <div class="w-full shrink-0 px-2 pt-1.5">
      <p class="block pb-1 text-sm leading-none">Connections</p>
      <ConnectionSelector class="w-full!" :workspace-id="workspaceId" />
    </div>

    <BaseContextMenu
      :context-menu-items="contextMenuItems"
      @on-clear-context-menu="onClearContextMenu"
    >
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2 pt-2">
        <!-- Actions -->
        <button
          type="button"
          class="flex h-8 shrink-0 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent"
          data-testid="agent-new-chat"
          @click="onNewChat"
        >
          <Icon name="hugeicons:quill-write-02" class="size-4!" />
          New chat
        </button>
        <button
          type="button"
          class="flex h-8 shrink-0 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent"
          data-testid="agent-skills"
          @click="openSettings('AI', 'skills')"
        >
          <Icon name="hugeicons:magic-wand-01" class="size-4!" />
          Skills
        </button>

        <!-- Projects -->
        <p class="mt-3 px-2 pb-1 text-xs font-medium text-muted-foreground">
          Projects
        </p>
        <button
          type="button"
          class="flex h-7 shrink-0 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent"
          data-testid="agent-new-project"
          @click="openCreateProject"
        >
          <Icon name="hugeicons:folder-add" class="size-4!" />
          New project
        </button>

        <template v-for="item in projectRows" :key="item.project.id">
          <AgentProjectItem
            :project="item.project"
            :expanded="item.expanded"
            :running="item.running"
            :thread-count="threadCountOf(item.project.id)"
            @toggle="toggleProject(item.project.id)"
            @new-chat="onNewChatInProject(item.project)"
            @settings="openProjectSettings(item.project)"
            @contextmenu="onProjectContextMenu(item.project)"
            @drop-thread="threadId => onMoveThread(threadId, item.project.id)"
          />
          <template v-if="item.expanded">
            <AgentThreadItem
              v-for="row in item.threads"
              :key="row.id"
              :row="row"
              nested
              :active="isActive(row.id)"
              :running="isRunning(row.id)"
              :editing="editingThreadId === row.id"
              @open="onOpenThread"
              @start-rename="id => (editingThreadId = id)"
              @cancel-rename="editingThreadId = null"
              @rename="onRenameThread"
              @delete="onDeleteThread"
              @contextmenu="onThreadContextMenu"
            />
            <button
              v-if="item.threads.length === 0"
              type="button"
              class="flex h-7 shrink-0 items-center gap-2 rounded-md pl-7 pr-2 text-left text-xs text-muted-foreground hover:bg-accent"
              @click="onNewChatInProject(item.project)"
            >
              No chats yet. Start one, or drag a chat here.
            </button>
          </template>
        </template>

        <!-- History -->
        <div
          class="mt-3 flex flex-col rounded-md"
          :class="
            isHistoryDropTarget ? 'bg-primary/5 ring-1 ring-primary/30' : ''
          "
          data-testid="agent-history"
          @dragover="onHistoryDragOver"
          @dragleave="isHistoryDropTarget = false"
          @drop="onHistoryDrop"
        >
          <div class="flex h-6 items-center justify-between gap-2 px-2 pb-1">
            <p class="text-xs font-medium text-muted-foreground">History</p>
            <Select
              v-if="connectionOptions.length > 1"
              v-model="connectionFilter"
            >
              <SelectTrigger
                class="h-6! max-w-44 gap-1 border-none px-1.5 text-xs shadow-none"
                aria-label="Filter by connection"
                data-testid="agent-history-connection-filter"
              >
                <Icon name="hugeicons:filter" class="size-3!" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem :value="ALL_CONNECTIONS" class="text-xs">
                  All connections
                </SelectItem>
                <SelectItem
                  v-for="option in connectionOptions"
                  :key="option.id"
                  :value="option.id"
                  class="text-xs"
                >
                  {{ option.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="relative px-0.5 pb-1">
            <Input
              v-model="searchInput"
              type="text"
              placeholder="Search threads..."
              class="h-8 w-full pr-6"
            />
            <button
              v-if="searchInput"
              type="button"
              class="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
              @click="searchInput = ''"
            >
              <Icon name="hugeicons:cancel-01" class="size-4!" />
            </button>
          </div>

          <AgentThreadItem
            v-for="row in historyRows"
            :key="row.id"
            :row="row"
            :active="isActive(row.id)"
            :running="isRunning(row.id)"
            :editing="editingThreadId === row.id"
            @open="onOpenThread"
            @start-rename="id => (editingThreadId = id)"
            @cancel-rename="editingThreadId = null"
            @rename="onRenameThread"
            @delete="onDeleteThread"
            @contextmenu="onThreadContextMenu"
          />

          <BaseEmpty
            v-if="historyRows.length === 0"
            class="py-6"
            :title="searchInput ? 'No matching chats' : 'No chat history yet'"
            :desc="
              searchInput
                ? 'Try other words, or clear the search.'
                : 'Start a new chat to ask everything about your data!'
            "
          >
            <Button
              v-if="!searchInput"
              variant="outline"
              size="xs"
              @click="onNewChat"
            >
              <Icon name="hugeicons:plus-sign" />
              Start chat
            </Button>
          </BaseEmpty>
        </div>
      </div>
    </BaseContextMenu>

    <AgentProjectDialog
      v-model:open="projectDialog.open"
      :project="projectDialog.project"
      :workspace-id="workspaceId"
      @delete="onDeleteFromDialog"
    />

    <AlertDialog v-model:open="isDeleteDialogOpen">
      <AlertDialogContent class="max-w-md border">
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete the project "{{ projectToDelete?.name }}"?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Its chats are kept and move back to History. The project's name and
            instructions are deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction @click="confirmDeleteProject">
            Delete project
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
