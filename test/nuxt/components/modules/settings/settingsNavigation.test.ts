import { mountSuspended } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, expect, it } from 'vitest';
import SettingsContainer from '~/components/modules/settings/containers/SettingsContainer.vue';
import { useSettingsModal } from '~/core/contexts/useSettingsModal';
import { useAppConfigStore } from '~/core/stores/appConfigStore';

const CONTAINER_STUBS = {
  Dialog: { template: '<div><slot /></div>' },
  DialogContent: { template: '<div><slot /></div>' },
  SidebarProvider: { template: '<div><slot /></div>' },
  Sidebar: { template: '<aside><slot /></aside>' },
  SidebarHeader: { template: '<div><slot /></div>' },
  SidebarContent: { template: '<div><slot /></div>' },
  SidebarGroup: { template: '<div><slot /></div>' },
  SidebarGroupContent: { template: '<div><slot /></div>' },
  SidebarMenu: { template: '<ul><slot /></ul>' },
  SidebarMenuItem: { template: '<li><slot /></li>' },
  SidebarMenuButton: {
    props: ['isActive'],
    template: '<button type="button" :data-active="isActive"><slot /></button>',
  },
  AppearanceConfig: { template: '<div data-test="appearance-panel" />' },
  EditorConfig: { template: '<div data-test="editor-panel" />' },
  QuickQueryConfig: { template: '<div data-test="quick-query-panel" />' },
  AiConfig: { template: '<div data-test="ai-panel" />' },
  BackupRestoreConfig: { template: '<div data-test="backup-panel" />' },
  DesktopConfig: { template: '<div data-test="desktop-panel" />' },
  McpServerConfig: { template: '<div data-test="mcp-panel" />' },
  TagManagementContainer: { template: '<div data-test="tags-panel" />' },
};

describe('Settings navigation persistence & sidebar search', () => {
  beforeEach(() => {
    const appConfigStore = useAppConfigStore();
    appConfigStore.settingsNavigation.activeNav = 'Appearance';
    appConfigStore.settingsNavigation.subTabs = {};

    const { closeSettings } = useSettingsModal();
    closeSettings();
  });

  it('remembers last visited nav and allows explicit openSettings(tab) override', () => {
    const appConfigStore = useAppConfigStore();
    const { isSettingsOpen, openSettings, closeSettings } = useSettingsModal();

    openSettings('AI');
    expect(isSettingsOpen.value).toBe(true);
    expect(appConfigStore.settingsNavigation.activeNav).toBe('AI');

    // User switches to Editor inside modal, then closes
    appConfigStore.setSettingsActiveNav('Editor');
    closeSettings();

    // Generic openSettings() keeps Editor
    openSettings();
    expect(appConfigStore.settingsNavigation.activeNav).toBe('Editor');

    // Explicit openSettings('AI') switches back to AI even though AI was previously opened
    closeSettings();
    openSettings('AI', 'chat');
    expect(appConfigStore.settingsNavigation.activeNav).toBe('AI');
    expect(appConfigStore.settingsNavigation.subTabs.AI).toBe('chat');
  });

  it('falls back to Appearance in SettingsContainer when saved nav is desktop-only on web', async () => {
    const appConfigStore = useAppConfigStore();
    const { openSettings } = useSettingsModal();

    appConfigStore.setSettingsActiveNav('Desktop');
    openSettings();

    const wrapper = await mountSuspended(SettingsContainer, {
      global: { stubs: CONTAINER_STUBS },
    });

    expect(wrapper.find('[data-test="appearance-panel"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Appearance');
  });

  it('persists nav selection across close and reopen in SettingsContainer', async () => {
    const { openSettings, closeSettings } = useSettingsModal();

    openSettings();
    const wrapper = await mountSuspended(SettingsContainer, {
      global: { stubs: CONTAINER_STUBS },
    });

    const quickQueryButton = wrapper
      .findAll('button')
      .find(btn => btn.text().includes('Quick Query'));
    expect(quickQueryButton).toBeDefined();

    await quickQueryButton!.trigger('click');
    expect(wrapper.find('[data-test="quick-query-panel"]').exists()).toBe(true);

    closeSettings();
    await nextTick();
    openSettings();
    await nextTick();

    expect(wrapper.find('[data-test="quick-query-panel"]').exists()).toBe(true);
  });

  it('searches settings in sidebar and jumps to matching nav and sub-tab', async () => {
    const appConfigStore = useAppConfigStore();
    const { openSettings } = useSettingsModal();

    openSettings();

    const wrapper = await mountSuspended(SettingsContainer, {
      global: { stubs: CONTAINER_STUBS },
    });

    const input = wrapper.find('input[aria-label="Search settings"]');
    expect(input.exists()).toBe(true);

    await input.setValue('chat font');
    expect(wrapper.text()).toContain('Chat UI');
    expect(wrapper.text()).toContain('AI › Chat');

    await input.trigger('keydown', { key: 'Enter' });

    expect(appConfigStore.settingsNavigation.activeNav).toBe('AI');
    expect(appConfigStore.settingsNavigation.subTabs.AI).toBe('chat');
    expect((input.element as HTMLInputElement).value).toBe('');
    expect(wrapper.find('[data-test="ai-panel"]').exists()).toBe(true);
  });

  it('clears search query on Escape without closing settings', async () => {
    const { isSettingsOpen, openSettings } = useSettingsModal();
    openSettings();

    const wrapper = await mountSuspended(SettingsContainer, {
      global: { stubs: CONTAINER_STUBS },
    });

    const input = wrapper.find('input[aria-label="Search settings"]');
    await input.setValue('safe mode');
    expect(wrapper.text()).toContain('Safe Mode');

    await input.trigger('keydown', { key: 'Escape' });

    expect((input.element as HTMLInputElement).value).toBe('');
    expect(isSettingsOpen.value).toBe(true);
  });
});
