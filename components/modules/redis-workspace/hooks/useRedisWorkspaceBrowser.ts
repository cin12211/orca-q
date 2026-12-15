import type { ComputedRef, Ref } from 'vue';
import { toast } from 'vue-sonner';
import { escapeRedisGlob } from '~/core/helpers/redis-key-pattern';
import type { Connection } from '~/core/stores';
import { useRedisWorkspaceStore } from '~/core/stores/useRedisWorkspaceStore';
import type { RedisWorkspaceSession } from '~/core/stores/useRedisWorkspaceStore';
import { useTabViewsStore } from '~/core/stores/useTabViewsStore';
import type {
  RedisBrowserResponse,
  RedisDatabaseOption,
  RedisDeleteResponse,
  RedisKeyDetail,
  RedisKeyInfo,
  RedisKeyListItem,
  RedisValueUpdatePayload,
} from '~/core/types/redis-workspace.types';
import {
  buildConnectionBody,
  getRedisUnavailableReason,
} from '../utils/redisWorkspace';

interface UseRedisWorkspaceBrowserParams {
  connection: Ref<Connection | undefined>;
  session: ComputedRef<RedisWorkspaceSession | null>;
  store: ReturnType<typeof useRedisWorkspaceStore>;
}

export function useRedisWorkspaceBrowser({
  connection,
  session,
  store,
}: UseRedisWorkspaceBrowserParams) {
  const databases = ref<RedisDatabaseOption[]>([]);
  const selectedKeyDetail = shallowRef<RedisKeyDetail | null>(null);
  const selectedKeyInfo = shallowRef<RedisKeyInfo | null>(null);
  const loadingKeys = ref(false);
  const loadingSelectedKeyDetail = ref(false);
  const loadingSelectedKeyInfo = ref(false);
  const savingValue = ref(false);
  const editUnavailableReason = ref('');
  let selectedKeyDetailRequestId = 0;
  let selectedKeyInfoRequestId = 0;

  const canEditSelectedValue = computed(
    () => !!selectedKeyDetail.value && !editUnavailableReason.value
  );

  const detailCache = new Map<string, RedisKeyDetail>();
  const infoCache = new Map<string, RedisKeyInfo>();

  const getDetailCacheKey = (databaseIndex: number, key: string) =>
    `${connection.value?.id}:${databaseIndex}:${key}`;

  const refreshDatabases = async () => {
    if (!connection.value || !session.value) {
      databases.value = [];
      return;
    }

    databases.value = await $fetch<RedisDatabaseOption[]>(
      '/api/redis/browser/databases',
      {
        method: 'POST',
        body: {
          ...buildConnectionBody(connection.value),
          databaseIndex: session.value.selectedDatabaseIndex,
        },
      }
    );
  };

  const notifyKeysChanged = (kind: 'reload' | 'deleted', changed: string[]) => {
    if (!session.value) {
      return;
    }

    store.notifyKeysChanged({
      connectionId: session.value.connectionId,
      databaseIndex: session.value.selectedDatabaseIndex,
      kind,
      keys: changed,
    });
  };

  /**
   * The key list itself is paged and lives in the sidebar browser
   * (useRedisKeyListing). This refreshes the database list (key counts) and
   * asks the sidebar to reload its pages.
   */
  const refreshKeys = async () => {
    if (!connection.value || !session.value) {
      databases.value = [];
      selectedKeyDetail.value = null;
      return;
    }

    loadingKeys.value = true;

    try {
      notifyKeysChanged('reload', []);
      await refreshDatabases();
      editUnavailableReason.value = '';
    } finally {
      loadingKeys.value = false;
    }
  };

  const refreshSelectedKeyInfo = async (
    key = session.value?.selectedKey,
    options?: { force?: boolean }
  ) => {
    if (!connection.value || !session.value || !key) {
      selectedKeyInfo.value = null;
      loadingSelectedKeyInfo.value = false;
      return;
    }

    const cacheKey = getDetailCacheKey(
      session.value.selectedDatabaseIndex,
      key
    );
    const cached = infoCache.get(cacheKey);

    if (!options?.force && cached) {
      selectedKeyInfo.value = cached;
      loadingSelectedKeyInfo.value = false;
      return;
    }

    const requestId = ++selectedKeyInfoRequestId;
    loadingSelectedKeyInfo.value = true;

    try {
      const info = await $fetch<RedisKeyInfo>('/api/redis/browser/value/info', {
        method: 'POST',
        body: {
          ...buildConnectionBody(connection.value),
          databaseIndex: session.value.selectedDatabaseIndex,
          key,
        },
      });

      if (requestId !== selectedKeyInfoRequestId) {
        return;
      }

      infoCache.set(cacheKey, info);
      selectedKeyInfo.value = info;
    } finally {
      if (requestId === selectedKeyInfoRequestId) {
        loadingSelectedKeyInfo.value = false;
      }
    }
  };

  const refreshSelectedKeyDetail = async (
    key = session.value?.selectedKey,
    options?: { force?: boolean }
  ) => {
    if (!connection.value || !session.value || !key) {
      selectedKeyDetail.value = null;
      selectedKeyInfo.value = null;
      editUnavailableReason.value = '';
      loadingSelectedKeyDetail.value = false;
      loadingSelectedKeyInfo.value = false;
      return;
    }

    const cacheKey = getDetailCacheKey(
      session.value.selectedDatabaseIndex,
      key
    );
    const cached = detailCache.get(cacheKey);

    if (!options?.force && cached) {
      selectedKeyDetail.value = cached;
      selectedKeyInfo.value = cached;
      editUnavailableReason.value = '';
      loadingSelectedKeyDetail.value = false;
      loadingSelectedKeyInfo.value = false;
      return;
    }

    // Fire the lightweight metadata-only call alongside the full value
    // fetch so the header/badges can render before the (potentially slow)
    // value read finishes.
    void refreshSelectedKeyInfo(key, options);

    const requestId = ++selectedKeyDetailRequestId;
    selectedKeyDetail.value = null;
    loadingSelectedKeyDetail.value = true;

    try {
      const detail = await $fetch<RedisKeyDetail>('/api/redis/browser/value', {
        method: 'POST',
        body: {
          ...buildConnectionBody(connection.value),
          databaseIndex: session.value.selectedDatabaseIndex,
          key,
        },
      });

      if (requestId !== selectedKeyDetailRequestId) {
        return;
      }

      detailCache.set(cacheKey, detail);
      infoCache.set(cacheKey, detail);
      selectedKeyDetail.value = detail;
      selectedKeyInfo.value = detail;
      editUnavailableReason.value = '';
    } finally {
      if (requestId === selectedKeyDetailRequestId) {
        loadingSelectedKeyDetail.value = false;
      }
    }
  };

  const openKey = async (key: string) => {
    if (!session.value) {
      return;
    }

    store.patchSession(session.value.connectionId, {
      selectedKey: key,
      activeTool: 'browser',
    });
  };

  const focusKey = async (key: string) => {
    if (!session.value) {
      return;
    }

    await openKey(key);
    await refreshSelectedKeyDetail(key, { force: true });
  };

  const saveSelectedValue = async (payload: RedisValueUpdatePayload) => {
    if (!connection.value || !session.value?.selectedKey) {
      return;
    }

    savingValue.value = true;

    try {
      const updatedDetail = await $fetch<RedisKeyDetail>(
        '/api/redis/browser/value',
        {
          method: 'PATCH',
          body: {
            ...buildConnectionBody(connection.value),
            databaseIndex: session.value.selectedDatabaseIndex,
            key: session.value.selectedKey,
            previewKind: payload.previewKind,
            stringFormat: payload.stringFormat,
            tableKind: payload.tableKind,
            ttlSeconds: payload.ttlSeconds,
            value: payload.value,
          },
        }
      );

      const updatedCacheKey = getDetailCacheKey(
        session.value.selectedDatabaseIndex,
        session.value.selectedKey
      );
      detailCache.set(updatedCacheKey, updatedDetail);
      infoCache.set(updatedCacheKey, updatedDetail);
      selectedKeyDetail.value = updatedDetail;
      selectedKeyInfo.value = updatedDetail;
      editUnavailableReason.value = '';
      toast.success('Redis key saved successfully', {
        description: `Updated ${session.value.selectedKey}`,
      });
    } catch (error) {
      const unavailableReason = getRedisUnavailableReason(error, 'edit');
      if (unavailableReason) {
        editUnavailableReason.value = unavailableReason;
        return;
      }

      console.error('[useRedisWorkspace] Failed to save Redis value', error);
    } finally {
      savingValue.value = false;
    }
  };

  const isDeletingKey = ref(false);
  const tabViewStore = useTabViewsStore();

  const closeBrowserTabForConnection = async () => {
    if (!connection.value) {
      return;
    }

    await tabViewStore.closeTab(`redis-browser-${connection.value.id}`);
  };

  const handleDeletedKeySelection = async (deletedKeys: string[]) => {
    if (
      !session.value?.selectedKey ||
      !deletedKeys.includes(session.value.selectedKey)
    ) {
      return;
    }

    store.patchSession(session.value.connectionId, { selectedKey: null });
    selectedKeyDetail.value = null;
    selectedKeyInfo.value = null;
    await closeBrowserTabForConnection();
  };

  const deleteKey = async (key: string) => {
    if (!connection.value || !session.value) {
      return;
    }

    isDeletingKey.value = true;

    try {
      await $fetch<RedisDeleteResponse>('/api/redis/browser/value', {
        method: 'DELETE',
        body: {
          ...buildConnectionBody(connection.value),
          databaseIndex: session.value.selectedDatabaseIndex,
          key,
        },
      });

      const deletedCacheKey = getDetailCacheKey(
        session.value.selectedDatabaseIndex,
        key
      );
      detailCache.delete(deletedCacheKey);
      infoCache.delete(deletedCacheKey);
      await handleDeletedKeySelection([key]);
      notifyKeysChanged('deleted', [key]);
      void refreshDatabases().catch(() => undefined);
      toast.success('Redis key deleted', {
        description: `Deleted ${key}`,
      });
    } finally {
      isDeletingKey.value = false;
    }
  };

  const deleteKeys = async (keysToDelete: string[]) => {
    if (!connection.value || !session.value || keysToDelete.length === 0) {
      return;
    }

    isDeletingKey.value = true;

    try {
      await $fetch<RedisDeleteResponse>('/api/redis/browser/keys', {
        method: 'DELETE',
        body: {
          ...buildConnectionBody(connection.value),
          databaseIndex: session.value.selectedDatabaseIndex,
          keys: keysToDelete,
        },
      });

      keysToDelete.forEach(key => {
        const cacheKey = getDetailCacheKey(
          session.value!.selectedDatabaseIndex,
          key
        );
        detailCache.delete(cacheKey);
        infoCache.delete(cacheKey);
      });
      await handleDeletedKeySelection(keysToDelete);
      notifyKeysChanged('deleted', keysToDelete);
      void refreshDatabases().catch(() => undefined);
      toast.success('Redis keys deleted', {
        description: `Deleted ${keysToDelete.length} keys`,
      });
    } finally {
      isDeletingKey.value = false;
    }
  };

  const fetchGroupKeys = async (
    prefix: string,
    includeMetadata: boolean
  ): Promise<RedisKeyListItem[]> => {
    if (!connection.value || !session.value) {
      return [];
    }

    const result = await $fetch<RedisBrowserResponse>('/api/redis/browser', {
      method: 'POST',
      body: {
        ...buildConnectionBody(connection.value),
        databaseIndex: session.value.selectedDatabaseIndex,
        // Escape the prefix so keys containing *, ? or [ match literally.
        keyPattern: `${escapeRedisGlob(prefix)}:*`,
        ...(includeMetadata ? {} : { includeMetadata: false }),
      },
    });

    return result.keys;
  };

  const listGroupKeys = (prefix: string) => fetchGroupKeys(prefix, true);

  const previewGroupKeys = async (prefix: string): Promise<string[]> => {
    const items = await fetchGroupKeys(prefix, false);
    return items.map(item => item.key);
  };

  return {
    databases,
    selectedKeyDetail,
    selectedKeyInfo,
    loadingKeys,
    loadingSelectedKeyDetail,
    loadingSelectedKeyInfo,
    savingValue,
    isDeletingKey,
    editUnavailableReason,
    canEditSelectedValue,
    refreshKeys,
    refreshDatabases,
    refreshSelectedKeyDetail,
    refreshSelectedKeyInfo,
    openKey,
    focusKey,
    saveSelectedValue,
    deleteKey,
    deleteKeys,
    listGroupKeys,
    previewGroupKeys,
  };
}
