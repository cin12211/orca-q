import { storeToRefs } from 'pinia';
import type { RoutesNamesList } from '@typed-router/__routes';
import { useWorkspaceConnectionRoute } from '~/core/composables/useWorkspaceConnectionRoute';
import { appendSqlToContents } from '~/core/helpers/append-sql';
import { QUERY_FILE_ICON } from '~/core/helpers/query-file-icons';
import { useManagementConnectionStore } from '~/core/stores/managementConnectionStore';
import { useExplorerFileStore } from '~/core/stores/useExplorerFileStore';
import { TabViewType, useTabViewsStore } from '~/core/stores/useTabViewsStore';
import { useWSStateStore } from '~/core/stores/useWSStateStore';
import {
  WorkspaceSqlFileSource,
  WorkspaceTabOpenAction,
} from '~/core/types/entities';

export interface OpenTabOptions {
  id: string;
  name: string;
  icon?: string;
  iconClass?: string;
  type: TabViewType;
  routeName: RoutesNamesList;
  routeParams?: Record<string, any>;
  metadata?: any;
}

export function resolveRouteNameForTabType(type: TabViewType): RoutesNamesList {
  switch (type) {
    case TabViewType.AgentChat:
      return 'workspaceId-connectionId-agent-tabViewId';
    case TabViewType.RedisBrowser:
    case TabViewType.RedisPubSub:
    case TabViewType.RedisGroupOverview:
      return 'workspaceId-connectionId-redis-tabViewId' as RoutesNamesList;
    case TabViewType.MongoDatabaseOverview:
    case TabViewType.MongoCollectionDetail:
      return 'workspaceId-connectionId-mongodb-tabViewId' as RoutesNamesList;
    case TabViewType.RabbitQueueList:
    case TabViewType.RabbitQueueDetail:
    case TabViewType.RabbitExchangeDetail:
    case TabViewType.RabbitConnections:
    case TabViewType.RabbitUserDetail:
    case TabViewType.RabbitDefinitions:
      return 'workspaceId-connectionId-rabbitmq-tabViewId' as RoutesNamesList;
    case TabViewType.KafkaTopicList:
    case TabViewType.KafkaTopicDetail:
    case TabViewType.KafkaConsumerGroupList:
    case TabViewType.KafkaConsumerGroupDetail:
    case TabViewType.KafkaLive:
      return 'workspaceId-connectionId-kafka-tabViewId' as RoutesNamesList;
    default:
      return 'workspaceId-connectionId-quick-query-tabViewId';
  }
}

export const useTabManagement = () => {
  const tabViewStore = useTabViewsStore();
  const wsStateStore = useWSStateStore();
  const explorerFileStore = useExplorerFileStore();
  const { workspaceId, connectionId } = useWorkspaceConnectionRoute();
  const connectionStore = useManagementConnectionStore();
  const { schemaId } = storeToRefs(wsStateStore);

  const openTab = async (options: OpenTabOptions) => {
    if (!workspaceId.value || !connectionId.value) {
      return;
    }

    await tabViewStore.ensureTab({
      icon: options.icon || 'hugeicons:grid-table',
      iconClass: options.iconClass,
      id: options.id,
      name: options.name,
      type: options.type,
      routeName: options.routeName,
      routeParams: {
        ...options.routeParams,
        workspaceId: workspaceId.value,
        connectionId: connectionId.value,
      },
      connectionId: connectionId.value,
      schemaId: schemaId.value || '',
      workspaceId: workspaceId.value,
      metadata: {
        ...options.metadata,
        type: options.type,
      },
    });
  };

  const openCodeQueryTab = async (params: {
    id: string;
    name: string;
    icon?: string;
    metadata?: Record<string, any>;
  }) => {
    await openTab({
      id: params.id,
      name: params.name,
      icon: params.icon || QUERY_FILE_ICON,
      type: TabViewType.CodeQuery,
      routeName: 'workspaceId-connectionId-explorer-fileId',
      routeParams: {
        fileId: params.id,
      },
      metadata: {
        tableName: params.name,
        treeNodeId: params.id,
        ...params.metadata,
      },
    });
  };

  const openStarterSqlTab = async () => {
    const file = await explorerFileStore.ensureStarterSqlFile();

    if (!file) {
      return;
    }

    await openCodeQueryTab({
      id: file.id,
      name: file.title,
      icon: file.icon,
      metadata: {
        fileSource: WorkspaceSqlFileSource.Starter,
        openAction: WorkspaceTabOpenAction.SqlShortcut,
      },
    });
  };

  /**
   * Adds SQL to the end of the starter file (`sample.sql`, made if missing)
   * and opens it with the cursor on the new SQL, e.g. from the AI chat.
   */
  const appendToStarterSqlFile = async (sql: string) => {
    const file = await explorerFileStore.ensureStarterSqlFile();
    if (!file) return;

    const { contents } = await explorerFileStore.getFileContentById(file.id);
    const { contents: next, selection } = appendSqlToContents(contents, sql);

    // A closed editor restores the saved cursor; an open one takes `selection`.
    await explorerFileStore.updateFile({ id: file.id, cursorPos: selection });
    await explorerFileStore.setFileContentFromOutside(file.id, next, selection);

    await openCodeQueryTab({
      id: file.id,
      name: file.title,
      icon: file.icon,
      metadata: {
        fileSource: WorkspaceSqlFileSource.Starter,
        openAction: WorkspaceTabOpenAction.SqlShortcut,
      },
    });
  };

  /** Opens a new SQL file; `contents` fills it, e.g. SQL from the AI chat. */
  const openNewSqlFileTab = async (contents?: string) => {
    const file = await explorerFileStore.createNextSqlFile();

    if (!file) {
      return;
    }

    if (typeof contents === 'string' && contents) {
      await explorerFileStore.updateFileContent({ id: file.id, contents });
    }

    await openCodeQueryTab({
      id: file.id,
      name: file.title,
      icon: file.icon,
      metadata: {
        fileSource: WorkspaceSqlFileSource.ManualCreate,
        openAction: WorkspaceTabOpenAction.NewSqlFile,
      },
    });
  };

  const openSchemaItemTab = async (params: {
    id: string;
    name: string;
    type: TabViewType;
    icon?: string;
    iconClass?: string;
    itemValueId?: string | number;
    treeNodeId?: string;
  }) => {
    const tabId = `${params.name}-${schemaId.value}`;
    const virtualTableId =
      params.type === TabViewType.ViewDetail
        ? String(params.itemValueId ?? params.treeNodeId ?? '')
        : undefined;

    await openTab({
      id: tabId,
      name: params.name,
      icon: params.icon,
      iconClass: params.iconClass,
      type: params.type,
      routeName: resolveRouteNameForTabType(params.type),
      routeParams: {
        tabViewId: tabId,
      },
      metadata: {
        tableName: params.name,
        virtualTableId,
        functionId: String(params.itemValueId || ''),
        treeNodeId: params.treeNodeId,
      },
    });
  };

  const openRedisTab = async (params: {
    id: string;
    name: string;
    type:
      | TabViewType.RedisBrowser
      | TabViewType.RedisPubSub
      | TabViewType.RedisGroupOverview;
    icon?: string;
    iconClass?: string;
    metadata?: Record<string, any>;
  }) => {
    await openTab({
      id: params.id,
      name: params.name,
      icon: params.icon || 'hugeicons:database-sync-01',
      iconClass: params.iconClass,
      type: params.type,
      routeName: resolveRouteNameForTabType(params.type),
      routeParams: {
        tabViewId: params.id,
      },
      metadata: params.metadata,
    });
  };

  /** Open a RabbitMQ or Kafka tab; the id doubles as the route param. */
  const openBrokerTab = async (params: {
    id: string;
    name: string;
    type: TabViewType;
    icon: string;
    iconClass?: string;
    metadata?: Record<string, unknown>;
  }) => {
    await openTab({
      ...params,
      routeName: resolveRouteNameForTabType(params.type),
      routeParams: { tabViewId: params.id },
    });
  };

  const openMongoDatabaseTab = async (params: { databaseName: string }) => {
    await openTab({
      id: `mongo-database-${params.databaseName}`,
      name: params.databaseName,
      icon: 'hugeicons:database',
      iconClass: 'text-yellow-500',
      type: TabViewType.MongoDatabaseOverview,
      routeName: resolveRouteNameForTabType(TabViewType.MongoDatabaseOverview),
      routeParams: {
        tabViewId: `mongo-database-${params.databaseName}`,
      },
      metadata: {
        databaseName: params.databaseName,
      },
    });
  };

  const openMongoCollectionTab = async (params: {
    databaseName: string;
    collectionName: string;
  }) => {
    const tabId = `mongo-collection-${params.databaseName}-${params.collectionName}`;
    const name = `${params.collectionName} - ${params.databaseName}`;

    await tabViewStore.updateTabName(tabId, name);

    await openTab({
      id: tabId,
      name,
      icon: 'hugeicons:files-01',
      iconClass: 'text-emerald-500',
      type: TabViewType.MongoCollectionDetail,
      routeName: resolveRouteNameForTabType(TabViewType.MongoCollectionDetail),
      routeParams: {
        tabViewId: tabId,
      },
      metadata: {
        databaseName: params.databaseName,
        collectionName: params.collectionName,
      },
    });
  };

  const openUserPermissionsTab = async (params: {
    roleName: string;
    icon?: string;
    iconClass?: string;
    treeNodeId?: string;
  }) => {
    const tabId = `user-permissions-${params.roleName}`;

    await openTab({
      id: tabId,
      name: `${params.roleName} Permissions`,
      icon: params.icon || 'hugeicons:user-circle',
      iconClass: params.iconClass,
      type: TabViewType.UserPermissions,
      routeName: 'workspaceId-connectionId-user-permissions-roleName',
      routeParams: {
        roleName: params.roleName,
      },
      metadata: {
        roleName: params.roleName,
        treeNodeId: params.treeNodeId,
      },
    });
  };

  const openInstanceInsightsTab = async (params?: {
    databaseName?: string;
    databaseIndex?: number;
  }) => {
    if (!workspaceId.value || !connectionId.value) return;

    const selectedConnection = connectionStore.connections.find(
      c => c.id === connectionId.value
    );

    const databaseName =
      params?.databaseName ||
      selectedConnection?.database ||
      selectedConnection?.name ||
      'Instance Insights';

    const tabId = `instance-insights-${connectionId.value}`;

    await openTab({
      id: tabId,
      name: `${databaseName} - Insights`,
      icon: 'hugeicons:activity-02',
      iconClass: 'text-primary',
      type: TabViewType.InstanceInsights,
      routeName: 'workspaceId-connectionId-instance-insights',
      routeParams: {
        workspaceId: workspaceId.value,
        connectionId: connectionId.value,
      },
      metadata: {
        openAction: WorkspaceTabOpenAction.InstanceInsights,
        databaseIndex: params?.databaseIndex,
      },
    });
  };

  const openSchemaDiffTab = async () => {
    if (!workspaceId.value || !connectionId.value) return;

    const selectedConnection = connectionStore.connections.find(
      c => c.id === connectionId.value
    );

    const databaseName =
      selectedConnection?.database || selectedConnection?.name || 'Schema Diff';

    const tabId = `schema-diff-${connectionId.value}`;

    await openTab({
      id: tabId,
      name: `${databaseName} · Schema Diff`,
      icon: 'hugeicons:git-compare',
      iconClass: 'text-primary',
      type: TabViewType.SchemaDiff,
      routeName: 'workspaceId-connectionId-database-tools-schema-diff',
      routeParams: {
        workspaceId: workspaceId.value,
        connectionId: connectionId.value,
      },
      metadata: {
        toolType: 'schema-diff',
        module: 'database-tools',
      },
    });
  };

  const openDatabaseToolsTab = async (params: {
    databaseName: string;
    type?: 'export' | 'import';
  }) => {
    if (!workspaceId.value || !connectionId.value) return;

    const tabId = `database-tools-${connectionId.value}`;
    const toolTab = params.type ?? 'export';

    await openTab({
      id: tabId,
      name: `${params.databaseName} · Backup & Restore`,
      icon: 'hugeicons:database-import',
      type: TabViewType.DatabaseTools,
      routeName: 'workspaceId-connectionId-database-tools-backup-restore-name',
      routeParams: {
        name: toolTab,
      },
      metadata: {
        toolType: 'backup-restore',
        backupRestoreTab: toolTab,
        module: 'database-tools',
      },
    });
  };

  return {
    openTab,
    openCodeQueryTab,
    openStarterSqlTab,
    openNewSqlFileTab,
    appendToStarterSqlFile,
    openSchemaItemTab,
    openRedisTab,
    openBrokerTab,
    openMongoDatabaseTab,
    openMongoCollectionTab,
    openUserPermissionsTab,
    openInstanceInsightsTab,
    openSchemaDiffTab,
    openDatabaseToolsTab,
  };
};
