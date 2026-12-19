import { useAppConfigStore } from '~/core/stores/appConfigStore';

/**
 * Global settings modal control
 * Allows opening settings modal from anywhere in the app
 */
const isSettingsOpen = ref(false);

export function useSettingsModal() {
  const openSettings = (tab?: string, subTab?: string) => {
    if (tab) {
      const appConfigStore = useAppConfigStore();
      appConfigStore.setSettingsActiveNav(tab);
      if (subTab) {
        appConfigStore.setSettingsSubTab(tab, subTab);
      }
    }
    isSettingsOpen.value = true;
  };

  const closeSettings = () => {
    isSettingsOpen.value = false;
  };

  return {
    isSettingsOpen,
    openSettings,
    closeSettings,
  };
}
