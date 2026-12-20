<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  watch,
  type Component,
} from 'vue';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Dialog,
  DialogContent,
  Icon,
  Input,
} from '#components';
import { TagManagementContainer } from '@/components/modules/environment-tag';
import { useSettingsModal } from '~/core/contexts/useSettingsModal';
import { isDesktopApp } from '~/core/helpers/environment';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import {
  AgentConfig,
  AiConfig,
  AppearanceConfig,
  BackupRestoreConfig,
  DesktopConfig,
  EditorConfig,
  McpServerConfig,
  QuickQueryConfig,
  TableAppearanceConfig,
} from '../components';
import { SETTINGS_NAV_ITEMS, SETTINGS_SEARCH_ITEMS } from '../constants';
import { SettingsComponentKey, type SettingsSearchItem } from '../types';
import { searchSettingsItems } from '../utils';

const SETTINGS_COMPONENTS: Record<SettingsComponentKey, Component> = {
  DesktopConfig,
  EditorConfig,
  QuickQueryConfig,
  AgentConfig,
  AiConfig,
  AppearanceConfig,
  TableAppearanceConfig,
  BackupRestoreConfig,
  EnvironmentTagsConfig: TagManagementContainer,
  McpServerConfig,
};

const HIGHLIGHT_CLASSES = [
  'ring-2',
  'ring-primary/50',
  'rounded-lg',
  'transition-all',
];

const appConfigStore = useAppConfigStore();
const { isSettingsOpen } = useSettingsModal();

const searchQuery = ref('');
const highlightedSearchIndex = ref(0);
const contentContainerRef = ref<HTMLElement | null>(null);

let highlightTimer: ReturnType<typeof setTimeout> | null = null;
let highlightedElement: HTMLElement | null = null;

const settingNavs = computed(() =>
  SETTINGS_NAV_ITEMS.filter(item => !item.desktopOnly || isDesktopApp()).map(
    item => ({
      ...item,
      component: item.componentKey
        ? SETTINGS_COMPONENTS[item.componentKey]
        : null,
    })
  )
);

const allowedNavNames = computed(
  () =>
    new Set(
      settingNavs.value.filter(item => !item.disable).map(item => item.name)
    )
);

const navIconMap = computed(
  () => new Map(settingNavs.value.map(item => [item.name, item.icon]))
);

const activeNavItem = computed(() => {
  const savedNav = appConfigStore.settingsNavigation.activeNav;
  const matched = settingNavs.value.find(
    nav => nav.name === savedNav && !nav.disable
  );
  return matched ?? settingNavs.value[0];
});

const activeNavName = computed(() => activeNavItem.value?.name ?? '');
const activeNav = computed(() => activeNavItem.value?.component ?? null);

const isSearching = computed(() => searchQuery.value.trim().length > 0);

const searchResults = computed(() =>
  searchSettingsItems(SETTINGS_SEARCH_ITEMS, searchQuery.value, {
    isDesktop: isDesktopApp(),
    allowedNavNames: allowedNavNames.value,
  })
);

const clearHighlight = () => {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
  if (highlightedElement) {
    highlightedElement.classList.remove(...HIGHLIGHT_CLASSES);
    highlightedElement = null;
  }
};

const scrollToSection = async (sectionId: string) => {
  await nextTick();
  const container = contentContainerRef.value;
  if (!container) return;

  const target = container.querySelector<HTMLElement>(
    `[data-settings-section="${sectionId}"]`
  );
  if (!target) return;

  clearHighlight();
  target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  target.classList.add(...HIGHLIGHT_CLASSES);
  highlightedElement = target;

  highlightTimer = setTimeout(() => {
    clearHighlight();
  }, 1200);
};

// Handle sidebar item click
const handleNavClick = ({
  name,
  disable,
}: (typeof settingNavs.value)[number]) => {
  if (disable) {
    return;
  }

  appConfigStore.setSettingsActiveNav(name);
};

const handleSelectSearchResult = (result: SettingsSearchItem) => {
  appConfigStore.setSettingsActiveNav(result.navName);
  if (result.subTab) {
    appConfigStore.setSettingsSubTab(result.navName, result.subTab);
  }

  searchQuery.value = '';

  if (result.sectionId) {
    void scrollToSection(result.sectionId);
  }
};

const handleSearchKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    if (searchQuery.value) {
      event.preventDefault();
      event.stopPropagation();
      searchQuery.value = '';
    }
    return;
  }

  const results = searchResults.value;
  if (!results.length) return;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    highlightedSearchIndex.value =
      (highlightedSearchIndex.value + 1) % results.length;
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    highlightedSearchIndex.value =
      (highlightedSearchIndex.value - 1 + results.length) % results.length;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const selected = results[highlightedSearchIndex.value];
    if (selected) {
      handleSelectSearchResult(selected);
    }
  }
};

const getSearchResultPath = (result: SettingsSearchItem) =>
  result.subTabLabel
    ? `${result.navName} › ${result.subTabLabel}`
    : result.navName;

useHotkeys([
  {
    callback: () => (isSettingsOpen.value = !isSettingsOpen.value),
    key: 'meta+,',
  },
]);

onBeforeUnmount(() => {
  clearHighlight();
});

watch(searchQuery, () => {
  highlightedSearchIndex.value = 0;
});

watch(isSettingsOpen, open => {
  if (!open) {
    searchQuery.value = '';
    clearHighlight();
  }
});
</script>

<template>
  <Dialog v-if="isSettingsOpen" v-model:open="isSettingsOpen">
    <DialogContent
      class="overflow-hidden p-0 max-h-[85vh] md:max-w-[85vw] lg:max-w-[85vw]"
    >
      <SidebarProvider class="items-start">
        <Sidebar collapsible="none" class="flex">
          <SidebarHeader class="p-2 pb-1">
            <div class="relative flex items-center">
              <Icon
                name="hugeicons:search-01"
                class="pointer-events-none absolute left-2.5 size-3.5! text-muted-foreground"
              />
              <Input
                v-model="searchQuery"
                type="text"
                placeholder="Search settings..."
                aria-label="Search settings"
                class="h-8 bg-background pl-8 pr-7 text-xs shadow-none"
                @keydown="handleSearchKeydown"
              />
              <button
                v-if="searchQuery"
                type="button"
                aria-label="Clear settings search"
                class="absolute right-2 flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground cursor-pointer"
                @click="searchQuery = ''"
              >
                <Icon name="hugeicons:cancel-01" class="size-3.5!" />
              </button>
            </div>
          </SidebarHeader>

          <SidebarContent class="p-2 pt-1">
            <SidebarGroup v-if="isSearching">
              <SidebarGroupContent>
                <div
                  v-if="searchResults.length === 0"
                  class="px-2 py-6 text-center text-xs text-muted-foreground"
                >
                  No settings found
                </div>
                <SidebarMenu v-else>
                  <SidebarMenuItem
                    v-for="(result, index) in searchResults"
                    :key="result.id"
                    class="cursor-pointer"
                  >
                    <SidebarMenuButton
                      as-child
                      :is-active="index === highlightedSearchIndex"
                      :class="[
                        'h-auto py-1.5',
                        index === highlightedSearchIndex && 'border',
                      ]"
                      @mouseenter="highlightedSearchIndex = index"
                      @click="handleSelectSearchResult(result)"
                    >
                      <a class="flex items-start gap-2">
                        <Icon
                          :name="
                            navIconMap.get(result.navName) ??
                            'hugeicons:settings-01'
                          "
                          class="mt-0.5 size-4! shrink-0"
                        />
                        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span class="truncate text-xs font-medium">
                            {{ result.label }}
                          </span>
                          <span
                            class="truncate text-[11px] text-muted-foreground"
                          >
                            {{ getSearchResultPath(result) }}
                          </span>
                          <span
                            class="line-clamp-2 text-[11px] leading-snug text-muted-foreground/80"
                          >
                            {{ result.description }}
                          </span>
                        </div>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup v-else>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem
                    class="cursor-pointer"
                    v-for="item in settingNavs"
                    :key="item.name"
                    :disabled="item.disable"
                  >
                    <SidebarMenuButton
                      as-child
                      :is-active="item.name === activeNavName"
                      @click="handleNavClick(item)"
                      :class="[
                        item.disable && 'cursor-not-allowed opacity-60',
                        item.name === activeNavName && 'border',
                      ]"
                    >
                      <a>
                        <!-- svg mode + stroke-current: hugeicons:mcp-server has no stroke of its own -->
                        <Icon
                          :name="item.icon"
                          mode="svg"
                          class="size-4! stroke-current"
                        />
                        <span>{{ item.name }}</span>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <main
          ref="contentContainerRef"
          class="flex h-[85vh] py-3 flex-1 flex-col overflow-y-auto"
        >
          <header
            class="flex h-10 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12"
          >
            <div class="flex items-center gap-2 px-4">
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem class="md:block"> Settings </BreadcrumbItem>
                  <BreadcrumbSeparator class="md:block" />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{{ activeNavName }}</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>
          </header>
          <div class="flex flex-1 flex-col gap-4 p-4 mr-4 pr-0 pt-0">
            <div
              class="aspect-video w-full h-full rounded-xl p-2 px-0"
              tabindex="-1"
            >
              <component :is="activeNav" />
            </div>
          </div>
        </main>
      </SidebarProvider>
    </DialogContent>
  </Dialog>
</template>
