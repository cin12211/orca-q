import { refDebounced } from '@vueuse/core';
import {
  ContextMenuItemType,
  type ContextMenuItem,
} from '~/components/base/context-menu/menuContext.type';
import { useWorkspaceConnectionRoute } from '~/core/composables/useWorkspaceConnectionRoute';
import { DEFAULT_DEBOUNCE_INPUT } from '~/core/constants';
import { useAppContext } from '~/core/contexts/useAppContext';
import { useWSStateStore } from '~/core/stores';
import { useAgentStore, type AgentHistoryRow } from '~/core/stores/agentStore';
import { useManagementConnectionStore } from '~/core/stores/managementConnectionStore';
import { TabViewType, useTabViewsStore } from '~/core/stores/useTabViewsStore';
import type { AiProject } from '~/core/types/ai.types';

/** "All connections" in the history filter. */
export const ALL_CONNECTIONS = '__all__';

export interface AgentConnectionFilterOption {
  id: string;
  name: string;
}

const AGENT_TAB_ID = 'agent-workspace';

const matches = (row: AgentHistoryRow, query: string) =>
  !query ||
  row.title.toLowerCase().includes(query) ||
  row.preview.toLowerCase().includes(query);

/**
 * The agent sidebar: new chat, projects with their threads, and the
 * history of threads outside any project, filtered by search and connection.
 */
export function useManagementAgentSidebar() {
  const agentStore = useAgentStore();
  const wsStateStore = useWSStateStore();
  const tabViewStore = useTabViewsStore();
  const connectionStore = useManagementConnectionStore();
  const { openWorkspaceWithConnection } = useAppContext();
  const { workspaceId, connectionId } = useWorkspaceConnectionRoute();

  const searchInput = shallowRef('');
  const debouncedSearch = refDebounced(searchInput, DEFAULT_DEBOUNCE_INPUT);
  const connectionFilter = ref<string>(ALL_CONNECTIONS);
  const contextMenuItems = ref<ContextMenuItem[]>([]);
  const expandedProjectIds = ref<Set<string>>(new Set());
  const editingThreadId = ref<string | null>(null);

  const projectDialog = reactive<{
    open: boolean;
    project: AiProject | null;
  }>({ open: false, project: null });
  const projectToDelete = ref<AiProject | null>(null);
  const isDeleteDialogOpen = ref(false);

  watchEffect(() => {
    agentStore.currentWorkspaceId.value = workspaceId.value || '';
  });

  const query = computed(() => debouncedSearch.value.trim().toLowerCase());

  const projectIds = computed(
    () => new Set(agentStore.projects.value.map(project => project.id))
  );

  /** Threads of a project that no longer exists show in the history. */
  const projectOf = (row: AgentHistoryRow) =>
    row.projectId && projectIds.value.has(row.projectId) ? row.projectId : null;

  const connectionOptions = computed<AgentConnectionFilterOption[]>(() => {
    const seen = new Map<string, string>();
    for (const row of agentStore.histories.value) {
      if (row.connectionId && !seen.has(row.connectionId)) {
        seen.set(row.connectionId, row.connectionName || 'Unnamed connection');
      }
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  });

  const historyRows = computed(() =>
    agentStore.histories.value.filter(
      row =>
        !projectOf(row) &&
        matches(row, query.value) &&
        (connectionFilter.value === ALL_CONNECTIONS ||
          row.connectionId === connectionFilter.value)
    )
  );

  const projectRows = computed(() =>
    agentStore.projects.value.map(project => {
      const threads = agentStore.histories.value.filter(
        row => projectOf(row) === project.id && matches(row, query.value)
      );
      return {
        project,
        threads,
        // A search opens every project that has a match.
        expanded: query.value
          ? threads.length > 0
          : expandedProjectIds.value.has(project.id),
        running: threads.some(row =>
          agentStore.runningThreadIds.value.has(row.id)
        ),
      };
    })
  );

  const visibleProjectRows = computed(() =>
    query.value
      ? projectRows.value.filter(
          row =>
            row.threads.length > 0 ||
            row.project.name.toLowerCase().includes(query.value)
        )
      : projectRows.value
  );

  const isRunning = (threadId: string) =>
    agentStore.runningThreadIds.value.has(threadId);

  const isActive = (threadId: string) =>
    agentStore.activeHistoryId.value === threadId;

  const toggleProject = (projectId: string) => {
    const next = new Set(expandedProjectIds.value);
    if (next.has(projectId)) next.delete(projectId);
    else next.add(projectId);
    expandedProjectIds.value = next;
  };

  const openAgentTab = async (historyId?: string, onConnectionId?: string) => {
    if (!workspaceId.value || !connectionId.value) return;

    const targetConnectionId = onConnectionId ?? connectionId.value;

    await tabViewStore.openTab({
      id: AGENT_TAB_ID,
      workspaceId: workspaceId.value,
      connectionId: targetConnectionId,
      schemaId: wsStateStore.schemaId || '',
      name: 'AI Agent',
      icon: 'hugeicons:ai-magic',
      type: TabViewType.AgentChat,
      routeName: 'workspaceId-connectionId-agent-tabViewId',
      routeParams: {
        tabViewId: AGENT_TAB_ID,
        connectionId: targetConnectionId,
      },
      metadata: {
        type: TabViewType.AgentChat,
        historyId,
      },
    });

    await tabViewStore.selectTab(AGENT_TAB_ID);
  };

  const onNewChat = async () => {
    agentStore.startNewChat(null);
    await openAgentTab();
  };

  /**
   * A new chat in a project: on the project's default connection when it
   * has one in this workspace, with its model and effort (applied by the
   * chat when it opens).
   */
  const onNewChatInProject = async (project: AiProject) => {
    const defaultConnectionId = project.settings.connectionId;
    const workspaceConnections = connectionStore.getConnectionsByWorkspaceId(
      workspaceId.value
    );
    const switchTo =
      defaultConnectionId &&
      defaultConnectionId !== connectionId.value &&
      workspaceConnections.some(c => c.id === defaultConnectionId)
        ? defaultConnectionId
        : undefined;

    expandedProjectIds.value = new Set([
      ...expandedProjectIds.value,
      project.id,
    ]);

    if (switchTo) {
      await openWorkspaceWithConnection({
        connId: switchTo,
        wsId: workspaceId.value,
      });
    }
    agentStore.startNewChat(project.id);
    await openAgentTab(undefined, switchTo);
  };

  const onOpenThread = async (threadId: string) => {
    agentStore.openThread(threadId);
    await openAgentTab(threadId);
  };

  const onRenameThread = async (threadId: string, title: string) => {
    editingThreadId.value = null;
    const next = title.trim();
    const current = agentStore.threads.value.find(t => t.id === threadId);
    if (!next || next === current?.title) return;
    await agentStore.renameHistory(threadId, next);
  };

  const onDeleteThread = (threadId: string) =>
    agentStore.deleteHistory(threadId);

  const onMoveThread = async (threadId: string, projectId: string | null) => {
    const current = agentStore.threads.value.find(t => t.id === threadId);
    if (!current || (current.projectId ?? null) === projectId) return;
    await agentStore.moveThreadToProject(threadId, projectId);
    if (projectId) {
      expandedProjectIds.value = new Set([
        ...expandedProjectIds.value,
        projectId,
      ]);
    }
  };

  const openCreateProject = () => {
    projectDialog.project = null;
    projectDialog.open = true;
  };

  const openProjectSettings = (project: AiProject) => {
    projectDialog.project = project;
    projectDialog.open = true;
  };

  const askDeleteProject = (project: AiProject) => {
    projectToDelete.value = project;
    isDeleteDialogOpen.value = true;
  };

  /**
   * The dialog closes before its button's click runs, so the project is kept
   * until this reads it.
   */
  const confirmDeleteProject = async () => {
    const project = projectToDelete.value;
    isDeleteDialogOpen.value = false;
    if (project) await agentStore.deleteProject(project.id);
  };

  const threadCountOf = (projectId: string) =>
    agentStore.histories.value.filter(row => row.projectId === projectId)
      .length;

  const onThreadContextMenu = (row: AgentHistoryRow) => {
    const inProject = projectOf(row);
    const otherProjects = agentStore.projects.value.filter(
      project => project.id !== inProject
    );

    contextMenuItems.value = [
      {
        title: 'Open Thread',
        icon: 'hugeicons:chat-spark-01',
        type: ContextMenuItemType.ACTION,
        select: () => void onOpenThread(row.id),
      },
      {
        title: 'Rename Thread',
        icon: 'hugeicons:edit-02',
        type: ContextMenuItemType.ACTION,
        select: () => {
          editingThreadId.value = row.id;
        },
      },
      { type: ContextMenuItemType.SEPARATOR },
      {
        title: 'Move to Project',
        icon: 'hugeicons:folder-export',
        type: ContextMenuItemType.SUBMENU,
        condition: otherProjects.length > 0,
        items: otherProjects.map(project => ({
          title: project.name,
          icon: project.icon,
          type: ContextMenuItemType.ACTION,
          select: () => void onMoveThread(row.id, project.id),
        })),
      },
      {
        title: 'Remove from Project',
        icon: 'hugeicons:folder-remove',
        type: ContextMenuItemType.ACTION,
        condition: Boolean(inProject),
        select: () => void onMoveThread(row.id, null),
      },
      { type: ContextMenuItemType.SEPARATOR },
      {
        title: 'Delete Thread',
        icon: 'hugeicons:delete-02',
        type: ContextMenuItemType.ACTION,
        select: () => void onDeleteThread(row.id),
      },
    ];
  };

  const onProjectContextMenu = (project: AiProject) => {
    contextMenuItems.value = [
      {
        title: 'New Chat in Project',
        icon: 'hugeicons:quill-write-02',
        type: ContextMenuItemType.ACTION,
        select: () => void onNewChatInProject(project),
      },
      {
        title: 'Project Settings',
        icon: 'hugeicons:settings-02',
        type: ContextMenuItemType.ACTION,
        select: () => openProjectSettings(project),
      },
      { type: ContextMenuItemType.SEPARATOR },
      {
        title: 'Delete Project',
        icon: 'hugeicons:delete-02',
        type: ContextMenuItemType.ACTION,
        select: () => askDeleteProject(project),
      },
    ];
  };

  const onClearContextMenu = () => {
    contextMenuItems.value = [];
  };

  // Show the open thread's project expanded.
  watch(
    () => agentStore.activeProjectId.value,
    projectId => {
      if (projectId && !expandedProjectIds.value.has(projectId)) {
        expandedProjectIds.value = new Set([
          ...expandedProjectIds.value,
          projectId,
        ]);
      }
    },
    { immediate: true }
  );

  // A connection that no longer has threads falls back to all connections.
  watch(connectionOptions, options => {
    if (
      connectionFilter.value !== ALL_CONNECTIONS &&
      !options.some(option => option.id === connectionFilter.value)
    ) {
      connectionFilter.value = ALL_CONNECTIONS;
    }
  });

  return {
    workspaceId,
    searchInput,
    debouncedSearch,
    connectionFilter,
    connectionOptions,
    historyRows,
    projectRows: visibleProjectRows,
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
  };
}
