import { defineStore } from 'pinia';
import { ref } from 'vue';

export enum RedisBrowserViewMode {
  Tree = 'tree',
  List = 'list',
}

export type RedisWorkspaceSession = {
  connectionId: string;
  selectedDatabaseIndex: number;
  viewMode: RedisBrowserViewMode;
  keyPattern: string;
  keyTypeFilter: string[];
  selectedKey: string | null;
  activeTool: 'browser' | 'pubsub';
};

/**
 * Broadcast from any Redis workspace instance (sidebar or a key tab) to the
 * sidebar key browser: either reload everything, or drop keys that were just
 * deleted without rescanning.
 */
export interface RedisKeysChange {
  id: number;
  connectionId: string;
  databaseIndex: number;
  kind: 'reload' | 'deleted';
  keys: string[];
}

const createRedisSession = (
  connectionId: string,
  defaultDatabaseIndex = 0
): RedisWorkspaceSession => ({
  connectionId,
  selectedDatabaseIndex: defaultDatabaseIndex,
  viewMode: RedisBrowserViewMode.Tree,
  keyPattern: '*',
  keyTypeFilter: [],
  selectedKey: null,
  activeTool: 'browser',
});

export const useRedisWorkspaceStore = defineStore('redis-workspace', () => {
  const sessions = ref<Record<string, RedisWorkspaceSession>>({});
  const keysChange = ref<RedisKeysChange | null>(null);
  let keysChangeId = 0;

  const ensureSession = (connectionId: string, defaultDatabaseIndex = 0) => {
    if (!sessions.value[connectionId]) {
      sessions.value[connectionId] = createRedisSession(
        connectionId,
        defaultDatabaseIndex
      );
    }

    return sessions.value[connectionId];
  };

  const patchSession = (
    connectionId: string,
    patch: Partial<RedisWorkspaceSession>
  ) => {
    Object.assign(ensureSession(connectionId), patch);
  };

  const notifyKeysChanged = (change: Omit<RedisKeysChange, 'id'>) => {
    keysChangeId += 1;
    keysChange.value = { ...change, id: keysChangeId };
  };

  return {
    sessions,
    keysChange,
    ensureSession,
    patchSession,
    notifyKeysChanged,
  };
});
