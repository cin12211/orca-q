<script setup lang="ts">
import { Switch } from '#components';
import { toast } from 'vue-sonner';
import { useElectronUpdater } from '~/core/composables/useElectronUpdater';
import { formatBytes, isElectron, isMacOS } from '~/core/helpers';
import { useAppConfigStore } from '~/core/stores/appConfigStore';

interface StoragePaths {
  nativeDataPath: string | null;
  webStoragePath: string | null;
  logPath: string | null;
}

const {
  isSupported,
  status,
  availableUpdate,
  readyToRestartUpdate,
  isBusy,
  lastCheckedAt,
  lastError,
  downloadTotalBytes,
  downloadedBytes,
  checkForUpdates,
  installUpdate,
  restartToApplyUpdate,
  downloadProgress,
} = useElectronUpdater();
const appConfigStore = useAppConfigStore();
const isDevBuild = import.meta.dev;
const isElectronRuntime = isElectron();
const quitShortcutLabel = isMacOS() ? '⌘Q' : 'Ctrl+Q';
const storagePaths = shallowRef<StoragePaths | null>(null);
const storageError = ref<string | null>(null);
const isLoadingStoragePaths = ref(false);
const isOpeningStoragePath = ref(false);
const isOpeningLogFile = ref(false);

const formattedLastCheckedAt = computed(() => {
  if (!lastCheckedAt.value) {
    return null;
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(lastCheckedAt.value));
});

const formattedPublishedAt = computed(() => {
  const update = readyToRestartUpdate.value ?? availableUpdate.value;

  if (!update?.date) {
    return null;
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(update.date));
});

const downloadProgressLabel = computed(() => {
  if (!downloadedBytes.value) {
    return null;
  }

  if (downloadTotalBytes.value) {
    return `${formatBytes(downloadedBytes.value)} / ${formatBytes(downloadTotalBytes.value)}`;
  }

  return `${formatBytes(downloadedBytes.value)} downloaded`;
});

const statusLabel = computed(() => {
  switch (status.value) {
    case 'checking':
      return 'Checking GitHub Releases for a newer desktop build.';
    case 'available':
      return 'A newer signed desktop build is available. Review it from the status bar or download it here.';
    case 'up-to-date':
      return 'This desktop app is already on the latest published version.';
    case 'downloading':
      return 'Downloading and preparing the update package in the background.';
    case 'ready-to-restart':
      return 'The update is installed and waiting for you to restart the app.';
    case 'restarting':
      return 'Restarting the app to apply the update.';
    case 'error':
      return 'The last update action failed.';
    default:
      return appConfigStore.autoDownloadUpdates
        ? 'The app checks GitHub Releases, downloads new builds in the background, and waits for you to restart.'
        : 'The app checks GitHub Releases in the background and lets you decide when to download updates.';
  }
});

const webStorageDescription = computed(() => {
  if (storagePaths.value?.webStoragePath) {
    return 'WebView localStorage and IndexedDB live here.';
  }

  return 'Web storage path is not exposed on this platform yet.';
});

const loadStoragePaths = async () => {
  if (!isElectronRuntime) {
    return;
  }

  isLoadingStoragePaths.value = true;
  storageError.value = null;

  try {
    const mainPath = await window.electronAPI?.window.getStoragePath();
    const logPath = await window.electronAPI?.window.getLogPath();
    storagePaths.value = {
      nativeDataPath: mainPath ?? null,
      webStoragePath: 'Maintained by Electron Session internally',
      logPath: logPath ?? null,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to load desktop storage paths';

    storageError.value = message;
  } finally {
    isLoadingStoragePaths.value = false;
  }
};

const handleOpenStoragePath = async () => {
  isOpeningStoragePath.value = true;

  try {
    await window.electronAPI?.window.openStoragePath();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to open storage folder';

    storageError.value = message;
    toast(message, {
      description: 'Could not open the requested folder.',
    });
  } finally {
    isOpeningStoragePath.value = false;
  }
};

const handleOpenLogFile = async () => {
  isOpeningLogFile.value = true;

  try {
    await window.electronAPI?.window.openLogFile();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to open log file';

    storageError.value = message;
    toast(message, {
      description: 'Could not open the app log file.',
    });
  } finally {
    isOpeningLogFile.value = false;
  }
};

const handleCheckNow = async () => {
  await checkForUpdates();
};

const handleInstallUpdate = async () => {
  await installUpdate();
};

const handleRestartUpdate = async () => {
  await restartToApplyUpdate();
};

onMounted(() => {
  void loadStoragePaths();
});
</script>

<template>
  <div class="h-full flex flex-col overflow-y-auto gap-4">
    <div data-settings-section="desktop-updates">
      <h4
        class="text-sm font-medium leading-7 text-primary flex items-center gap-1 mb-2"
      >
        <Icon name="hugeicons:logout-03" class="size-5!" /> Quit
      </h4>

      <div class="rounded-xl border p-4 flex flex-col gap-4">
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Confirm before quitting</p>
            <p class="text-xs text-muted-foreground">
              Ask before {{ quitShortcutLabel }} quits the app. Quitting from
              the menu or the Dock never asks.
            </p>
          </div>
          <Switch
            v-model="appConfigStore.confirmBeforeQuit"
            id="confirm-before-quit-toggle"
            class="cursor-pointer"
          />
        </div>
      </div>
    </div>

    <div>
      <h4
        class="text-sm font-medium leading-7 text-primary flex items-center gap-1 mb-2"
      >
        <Icon name="hugeicons:download-04" class="size-5!" /> Desktop updates
      </h4>

      <div class="rounded-xl border p-4 flex flex-col gap-4">
        <div class="flex items-start justify-between gap-4">
          <div class="flex flex-col gap-1">
            <p class="text-sm">Background update checks</p>
            <p class="text-xs text-muted-foreground">
              {{ statusLabel }}
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            :disabled="!isSupported || isBusy"
            @click="handleCheckNow"
          >
            Check now
          </Button>
        </div>

        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Auto-download updates</p>
            <p class="text-xs text-muted-foreground">
              Download new releases in the background so only restart/apply is
              left.
            </p>
          </div>
          <Switch
            v-model="appConfigStore.autoDownloadUpdates"
            id="auto-download-updates-toggle"
            class="cursor-pointer"
          />
        </div>

        <div
          v-if="!isSupported"
          class="rounded-lg border border-dashed p-3 text-sm text-muted-foreground"
        >
          Desktop updater is only available inside the Electron desktop app.
        </div>

        <template v-else>
          <div
            v-if="readyToRestartUpdate || availableUpdate"
            class="rounded-lg border bg-muted/30 p-3 flex flex-col gap-3"
          >
            <div class="flex items-start justify-between gap-4">
              <div class="flex flex-col gap-1">
                <p class="text-sm font-medium">
                  <template v-if="readyToRestartUpdate">
                    Update {{ readyToRestartUpdate.version }} is ready
                  </template>
                  <template v-else-if="availableUpdate">
                    Update {{ availableUpdate.version }} is available
                  </template>
                </p>
                <p class="text-xs text-muted-foreground">
                  Current version:
                  {{
                    (readyToRestartUpdate ?? availableUpdate)?.currentVersion
                  }}
                </p>
                <p
                  v-if="formattedPublishedAt"
                  class="text-xs text-muted-foreground"
                >
                  Published: {{ formattedPublishedAt }}
                </p>
              </div>

              <Button
                v-if="readyToRestartUpdate"
                type="button"
                size="sm"
                :disabled="isBusy"
                @click="handleRestartUpdate"
              >
                Restart to apply
              </Button>
              <Button
                v-else
                type="button"
                size="sm"
                :disabled="isBusy"
                @click="handleInstallUpdate"
              >
                {{ status === 'error' ? 'Retry download' : 'Download update' }}
              </Button>
            </div>

            <p
              v-if="(readyToRestartUpdate ?? availableUpdate)?.body"
              class="text-xs text-muted-foreground whitespace-pre-wrap"
            >
              {{ (readyToRestartUpdate ?? availableUpdate)?.body }}
            </p>
          </div>

          <div
            v-if="status === 'downloading'"
            class="rounded-lg border border-dashed p-3 flex flex-col gap-2 text-xs text-muted-foreground"
          >
            <div class="flex items-center justify-between">
              <span>Download progress</span>
              <span>{{ downloadProgress }}%</span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                class="h-full rounded-full bg-green-500 transition-all duration-300"
                :style="{ width: `${downloadProgress}%` }"
              />
            </div>
            <p v-if="downloadProgressLabel">{{ downloadProgressLabel }}</p>
          </div>
        </template>

        <div class="flex flex-col gap-1 text-xs text-muted-foreground">
          <p v-if="formattedLastCheckedAt">
            Last checked: {{ formattedLastCheckedAt }}
          </p>
          <p v-if="lastError">Last error: {{ lastError }}</p>
          <p v-if="isElectronRuntime && isDevBuild">
            Development mode can check the updater, but install flow is intended
            for packaged releases.
          </p>
        </div>
      </div>
    </div>

    <div data-settings-section="desktop-data-location">
      <h4
        class="text-sm font-medium leading-7 text-primary flex items-center gap-1 mb-2"
      >
        <Icon name="hugeicons:folder-file-storage" class="size-5!" /> Data
        location
      </h4>

      <div class="rounded-xl border p-4 flex flex-col gap-4">
        <div
          v-if="!isElectronRuntime"
          class="rounded-lg border border-dashed p-3 text-sm text-muted-foreground"
        >
          Data folders are only available inside desktop apps.
        </div>

        <template v-else>
          <div class="rounded-lg border bg-muted/30 p-3 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-4">
              <div class="min-w-0 flex-1 flex flex-col gap-1">
                <p class="text-sm font-medium">Native data path</p>
                <p class="text-xs text-muted-foreground">
                  JSON persistence used by workspaces, connections, tabs, and
                  query history.
                </p>
                <code
                  class="text-xs break-all rounded-md bg-background/70 px-2 py-1 font-mono"
                >
                  {{
                    storagePaths?.nativeDataPath ||
                    (isLoadingStoragePaths ? 'Loading…' : 'Unavailable')
                  }}
                </code>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                :disabled="
                  !storagePaths?.nativeDataPath || isOpeningStoragePath
                "
                @click="handleOpenStoragePath()"
              >
                Open folder
              </Button>
            </div>
          </div>

          <div class="rounded-lg border bg-muted/30 p-3 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-4">
              <div class="min-w-0 flex-1 flex flex-col gap-1">
                <p class="text-sm font-medium">Web storage path</p>
                <p class="text-xs text-muted-foreground">
                  {{ webStorageDescription }}
                </p>
                <code
                  class="text-xs break-all rounded-md bg-background/70 px-2 py-1 font-mono"
                >
                  {{
                    storagePaths?.webStoragePath ||
                    (isLoadingStoragePaths ? 'Loading…' : 'Unavailable')
                  }}
                </code>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                :disabled="
                  !storagePaths?.webStoragePath || isOpeningStoragePath
                "
                @click="handleOpenStoragePath()"
              >
                Open folder
              </Button>
            </div>
          </div>

          <div class="rounded-lg border bg-muted/30 p-3 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-4">
              <div class="min-w-0 flex-1 flex flex-col gap-1">
                <p class="text-sm font-medium">App log file</p>
                <p class="text-xs text-muted-foreground">
                  Main-process diagnostics and updater events are written here.
                </p>
                <code
                  class="text-xs break-all rounded-md bg-background/70 px-2 py-1 font-mono"
                >
                  {{
                    storagePaths?.logPath ||
                    (isLoadingStoragePaths ? 'Loading…' : 'Unavailable')
                  }}
                </code>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                :disabled="!storagePaths?.logPath || isOpeningLogFile"
                @click="handleOpenLogFile()"
              >
                Open log
              </Button>
            </div>
          </div>

          <p v-if="storageError" class="text-xs text-destructive">
            {{ storageError }}
          </p>
        </template>
      </div>
    </div>
  </div>
</template>
