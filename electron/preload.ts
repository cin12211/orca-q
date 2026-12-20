import { contextBridge, ipcRenderer } from 'electron';
import type { IpcRendererEvent } from 'electron';
import type { ElectronPersistCollection as PersistCollection } from '~/core/storage/idbRegistry';

interface PersistFilter {
  field: string;
  value: unknown;
}

type PersistMatchMode = 'all' | 'any';

interface WindowSaveDialogOptions {
  title?: string;
  defaultPath?: string;
  filters?: Array<{
    name: string;
    extensions: string[];
  }>;
}

// ─── electronAPI surface ──────────────────────────────────────────────────────

const electronAPI = {
  runtime: { platform: process.platform, arch: process.arch },

  persist: {
    getAll: (collection: PersistCollection) =>
      ipcRenderer.invoke('persist:get-all', { collection }),

    getOne: (collection: PersistCollection, id: string) =>
      ipcRenderer.invoke('persist:get-one', { collection, id }),

    find: (
      collection: PersistCollection,
      filters: PersistFilter[],
      matchMode: PersistMatchMode = 'all'
    ) => ipcRenderer.invoke('persist:find', { collection, filters, matchMode }),

    upsert: (
      collection: PersistCollection,
      id: string,
      value: Record<string, unknown>
    ) => ipcRenderer.invoke('persist:upsert', { collection, id, value }),

    delete: (
      collection: PersistCollection,
      filters: PersistFilter[],
      matchMode: PersistMatchMode = 'all'
    ) =>
      ipcRenderer.invoke('persist:delete', { collection, filters, matchMode }),

    replaceAll: (
      collection: PersistCollection,
      values: Record<string, unknown>[]
    ) => ipcRenderer.invoke('persist:replace-all', { collection, values }),

    mergeAll: (
      collection: PersistCollection,
      values: Record<string, unknown>[]
    ) => ipcRenderer.invoke('persist:merge-all', { collection, values }),

    getAllPaginated: (
      collection: PersistCollection,
      page: number,
      pageSize: number
    ) =>
      ipcRenderer.invoke('persist:get-all-paginated', {
        collection,
        page,
        pageSize,
      }),
  },

  updater: {
    check: () => ipcRenderer.invoke('updater:check'),
    download: () => ipcRenderer.invoke('updater:download'),
    install: () => ipcRenderer.invoke('updater:install'),

    onUpdateAvailable: (cb: (info: unknown) => void) => {
      const handler = (_: IpcRendererEvent, info: unknown) => cb(info);
      ipcRenderer.on('updater:update-available', handler);
      return () =>
        ipcRenderer.removeListener('updater:update-available', handler);
    },

    onUpToDate: (cb: (info: unknown) => void) => {
      const handler = (_: IpcRendererEvent, info: unknown) => cb(info);
      ipcRenderer.on('updater:up-to-date', handler);
      return () => ipcRenderer.removeListener('updater:up-to-date', handler);
    },

    onProgress: (cb: (progress: unknown) => void) => {
      const handler = (_: IpcRendererEvent, progress: unknown) => cb(progress);
      ipcRenderer.on('updater:progress', handler);
      return () => ipcRenderer.removeListener('updater:progress', handler);
    },

    onReady: (cb: (info: unknown) => void) => {
      const handler = (_: IpcRendererEvent, info: unknown) => cb(info);
      ipcRenderer.on('updater:ready', handler);
      return () => ipcRenderer.removeListener('updater:ready', handler);
    },

    onError: (cb: (message: string) => void) => {
      const handler = (_: IpcRendererEvent, message: string) => cb(message);
      ipcRenderer.on('updater:error', handler);
      return () => ipcRenderer.removeListener('updater:error', handler);
    },
  },

  secrets: {
    isAvailable: () => ipcRenderer.invoke('secrets:is-available'),
    encrypt: (value: string) => ipcRenderer.invoke('secrets:encrypt', value),
    decrypt: (value: string) => ipcRenderer.invoke('secrets:decrypt', value),
  },

  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    pickSqliteFile: () => ipcRenderer.invoke('window:pick-sqlite-file'),
    pickDuckdbFile: () => ipcRenderer.invoke('window:pick-duckdb-file'),
    pickSaveFile: (options?: WindowSaveDialogOptions) =>
      ipcRenderer.invoke('window:pick-save-file', options),
    pickDirectory: () => ipcRenderer.invoke('window:pick-directory'),
    writeFile: (filePath: string, data: Uint8Array) =>
      ipcRenderer.invoke('window:write-file', { filePath, data }),
    openPath: (targetPath: string) =>
      ipcRenderer.invoke('window:open-path', targetPath),
    getStoragePath: () => ipcRenderer.invoke('window:get-storage-path'),
    openStoragePath: () => ipcRenderer.invoke('window:open-storage-path'),
    getLogPath: () => ipcRenderer.invoke('window:get-log-path'),
    openLogFile: () => ipcRenderer.invoke('window:open-log-file'),
    resetAllData: () => ipcRenderer.invoke('window:reset-all-data'),

    onOpenSettings: (cb: () => void) => {
      const handler = () => cb();
      ipcRenderer.on('window:open-settings', handler);
      return () => ipcRenderer.removeListener('window:open-settings', handler);
    },

    onConfirmBeforeQuitChanged: (cb: (enabled: boolean) => void) => {
      const handler = (_: IpcRendererEvent, enabled: boolean) => cb(enabled);
      ipcRenderer.on('window:confirm-before-quit-changed', handler);
      return () =>
        ipcRenderer.removeListener(
          'window:confirm-before-quit-changed',
          handler
        );
    },
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
