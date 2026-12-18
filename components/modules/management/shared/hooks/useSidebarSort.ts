import { useStorage } from '@vueuse/core';
import type {
  TreeSortOptions,
  TreeSortOrder,
} from '~/components/base/tree-folder/types';
import { LocalStorageKey } from '~/core/persist/LocalStorageManager';
import { getPlatformStorage } from '~/core/persist/storage-adapter';
import { normalizeSidebarSort } from '../utils/sidebarSort';

/** Sidebar panels with a sort control; values are persisted storage keys, never rename them. */
export enum SidebarSortPanel {
  UsersRoles = 'users-roles',
  Erd = 'erd',
  Explorer = 'explorer',
  Schemas = 'schemas',
  MongoSchemas = 'mongo-schemas',
  RabbitmqBrowser = 'rabbitmq-browser',
  KafkaBrowser = 'kafka-browser',
  RedisBrowser = 'redis-browser',
  RabbitmqUsers = 'rabbitmq-users',
}

/** Sort settings of one sidebar panel, remembered across app restarts. */
export function useSidebarSort(
  panel: SidebarSortPanel,
  defaultOrder: TreeSortOrder = null
) {
  const stored = useStorage<Record<string, unknown>>(
    LocalStorageKey.SIDEBAR_SORT_ORDER,
    {},
    getPlatformStorage()
  );

  return computed<TreeSortOptions>({
    get: () => normalizeSidebarSort(stored.value[panel], defaultOrder),
    set: sort => {
      stored.value = { ...stored.value, [panel]: sort };
    },
  });
}
