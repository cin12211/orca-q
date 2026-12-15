<script setup lang="ts">
// main.ts (or the entry that mounts Vue)
import { LoadingOverlay, MigrationScreen, TooltipProvider } from '#components';
import { CommandPaletteView } from '@/components/modules/command-palette';
import { useMigrationState } from '~/core/composables/useMigrationState';
import ElectronUpdateStartupDialog from './components/modules/app-shell/status-bar/components/ElectronUpdateStartupDialog.vue';
import ChangelogPopup from './components/modules/changelog/ChangelogPopup.vue';
import {
  StrictModeConfirmDialog,
  useStrictModeGuardState,
} from './components/modules/environment-tag';
import { GithubStarPromptContainer } from './components/modules/github-star';
import Settings from './components/modules/settings';
import { Toaster } from './components/ui/sonner';
import { useAppearance } from './core/composables/useAppearance';
import {
  scheduleElectronStartupUpdateCheck,
  startElectronBackgroundUpdateChecks,
} from './core/composables/useElectronUpdater';
import { DEFAULT_DEBOUNCE_INPUT } from './core/constants';
import { useAppContext } from './core/contexts';
import { useChangelogModal } from './core/contexts/useChangelogModal';
import { useSettingsModal } from './core/contexts/useSettingsModal';
import { useAppConfigStore } from './core/stores/appConfigStore';

// initIDB() init in plugins/01.app-initialization.client.ts

// AG-Grid Module registration load in plugins/00.ag-grid.client.ts

// Analytics initialization load in plugins/03.analytics.client.ts

const {
  strictModeDialogOpen,
  activeStrictModeTags,
  confirmStrictModeDialog,
  cancelStrictModeDialog,
} = useStrictModeGuardState();

const appLoading = useAppLoading();
const { isLoading } = useLoadingIndicator();
const { isBlocking: isMigrating } = useMigrationState();

const { connectToConnection } = useAppContext();
const { autoShowIfNewVersion } = useChangelogModal();
const { openSettings } = useSettingsModal();
const appConfigStore = useAppConfigStore();
let removeOpenSettingsListener: (() => void) | undefined;
let removeConfirmBeforeQuitListener: (() => void) | undefined;

useAppearance();

const route = useRoute('workspaceId-connectionId');

useHead({
  title: 'Orca Query',
});

// React to route changes and initial mount
watch(
  () => [route.params.workspaceId, route.params.connectionId],
  async ([workspaceId, connectionId]) => {
    if (!workspaceId || !connectionId) return;

    await connectToConnection({
      connId: connectionId as string,
      wsId: workspaceId as string,
      isRefresh: false, // Default to false for transitions
    });
  },
  { immediate: true }
);

onMounted(async () => {
  // Auto-show changelog if there's a new version
  autoShowIfNewVersion();

  removeOpenSettingsListener = window.electronAPI?.window.onOpenSettings?.(
    () => {
      openSettings();
    }
  );

  // "Do not ask me again" in the native Cmd+Q dialog turns the setting off.
  removeConfirmBeforeQuitListener =
    window.electronAPI?.window.onConfirmBeforeQuitChanged?.(enabled => {
      appConfigStore.confirmBeforeQuit = enabled;
    });

  scheduleElectronStartupUpdateCheck();
  startElectronBackgroundUpdateChecks();
});

onBeforeUnmount(() => {
  removeOpenSettingsListener?.();
  removeConfirmBeforeQuitListener?.();
});
</script>

<template>
  <ClientOnly>
    <MigrationScreen />
    <LoadingOverlay :visible="isLoading || appLoading.isLoading.value" />
    <NuxtLoadingIndicator
      :color="'repeating-linear-gradient(to right, #ffffff 0%, #000000 100%)'"
    />
    <TooltipProvider :delay-duration="DEFAULT_DEBOUNCE_INPUT">
      <div class="flex h-screen w-screen flex-col overflow-hidden">
        <DownloadBanner />
        <div class="flex-1 min-h-0">
          <NuxtLayout>
            <NuxtPage />
          </NuxtLayout>
        </div>
      </div>
    </TooltipProvider>

    <CommandPaletteView />
    <Settings />
    <ChangelogPopup />
    <ElectronUpdateStartupDialog />
    <GithubStarPromptContainer />
    <StrictModeConfirmDialog
      :open="strictModeDialogOpen"
      :strict-tags="activeStrictModeTags"
      @confirm="confirmStrictModeDialog"
      @cancel="cancelStrictModeDialog"
    />
    <Toaster position="top-right" :close-button="true" />
  </ClientOnly>
</template>

<style>
@import url('./assets/global.css');
@import url('./assets/css/json-editor-overrides.css');
@import url('./assets/css/vue-json-pretty-theme.css');
</style>
