import { useStorage } from '@vueuse/core';
import type { TreeSortOrder } from '~/components/base/tree-folder/types';
import { LocalStorageKey } from '~/core/persist/LocalStorageManager';
import { getPlatformStorage } from '~/core/persist/storage-adapter';

/** Sidebar panels with a sort toggle; values are persisted storage keys, never rename them. */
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

/** Alphabetical order of one sidebar panel, remembered across app restarts. */
export function useSidebarSortOrder(
  panel: SidebarSortPanel,
  defaultOrder: TreeSortOrder = null
) {
  const orders = useStorage<Record<string, TreeSortOrder>>(
    LocalStorageKey.SIDEBAR_SORT_ORDER,
    {},
    getPlatformStorage()
  );

  return computed<TreeSortOrder>({
    get: () => orders.value[panel] ?? defaultOrder,
    set: order => {
      orders.value = { ...orders.value, [panel]: order };
    },
  });
}
