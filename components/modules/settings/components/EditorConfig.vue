<script setup lang="ts">
import { Switch } from '#components';
import {
  DEFAULT_EDITOR_CONFIG,
  EDITOR_FONT_SIZES,
  EditorTheme,
  EditorThemeDark,
  EditorThemeLight,
} from '~/components/base/code-editor/constants';
import {
  MAX_CUSTOM_LAYOUTS,
  RawQueryEditorLayout,
  type CustomLayoutDefinition,
} from '~/components/modules/raw-query/constants';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import { LayoutBuilderDialog, LayoutPreview } from './layout-builder';

const appConfigStore = useAppConfigStore();

// --- Custom Layout Dialog ---
const isBuilderOpen = ref(false);
const editingLayout = ref<CustomLayoutDefinition | null>(null);

const openCreateDialog = () => {
  editingLayout.value = null;
  isBuilderOpen.value = true;
};

const openEditDialog = (layout: CustomLayoutDefinition) => {
  editingLayout.value = layout;
  isBuilderOpen.value = true;
};

const onSaveLayout = (layout: CustomLayoutDefinition) => {
  if (editingLayout.value) {
    const success = appConfigStore.updateCustomLayout(layout.id, {
      name: layout.name,
      direction: layout.direction,
      panels: layout.panels,
      innerSplit: layout.innerSplit,
    });

    if (!success) return;
  } else {
    const success = appConfigStore.addCustomLayout(layout);
    if (!success) return;
  }

  // Auto-apply the saved layout
  appConfigStore.applyCustomLayout(layout.id);
};

const onDeleteLayout = (id: string) => {
  appConfigStore.deleteCustomLayout(id);
};

const isPresetActive = (preset: RawQueryEditorLayout): boolean => {
  return (
    !appConfigStore.isUsingCustomLayout &&
    appConfigStore.codeEditorLayout === preset
  );
};

const onSelectPreset = (preset: RawQueryEditorLayout) => {
  appConfigStore.applyPresetLayout(preset);
};

const canAddLayout = computed(
  () => appConfigStore.customLayouts.length < MAX_CUSTOM_LAYOUTS
);
</script>
<template>
  <div class="h-full flex flex-col overflow-y-auto gap-4">
    <!-- Preset Layouts -->
    <div data-settings-section="editor-dynamic-layouts">
      <h4
        class="text-sm font-medium leading-7 text-primary flex items-center gap-1 mb-2"
      >
        <Icon name="hugeicons:layout-01" class="size-5!" /> Dynamic Layouts
      </h4>

      <div class="flex items-center gap-4 px-1">
        <!-- Vertical -->
        <div class="w-1/3">
          <p class="text-xs mb-0.5 text-accent-foreground">
            Vertical (Default)
          </p>
          <div
            class="grid grid-cols-5 grid-rows-5 cursor-pointer gap-2 h-36 border p-2 rounded-md"
            :class="{
              'ring ring-primary': isPresetActive(
                RawQueryEditorLayout.vertical
              ),
              'hover:ring': !isPresetActive(RawQueryEditorLayout.vertical),
            }"
            @click="onSelectPreset(RawQueryEditorLayout.vertical)"
          >
            <div
              className="col-span-4 row-span-3 border rounded-md bg-accent"
            ></div>
            <div
              className="col-span-5 row-span-2 col-start-1 row-start-4 border rounded-md bg-accent"
            ></div>
            <div
              className="row-span-3 col-start-5 row-start-1 border rounded-md bg-accent"
            ></div>
          </div>
        </div>

        <!-- Horizontal with Variables -->
        <div class="w-1/3">
          <p class="text-xs mb-0.5 text-accent-foreground">
            Horizontal with variables
          </p>
          <div
            class="grid grid-cols-5 grid-rows-6 cursor-pointer gap-2 h-36 border p-2 rounded-md"
            :class="{
              'ring ring-primary': isPresetActive(
                RawQueryEditorLayout.horizontalWithVariables
              ),
              'hover:ring': !isPresetActive(
                RawQueryEditorLayout.horizontalWithVariables
              ),
            }"
            @click="
              onSelectPreset(RawQueryEditorLayout.horizontalWithVariables)
            "
          >
            <div
              class="col-span-3 row-span-4 border rounded-md bg-accent"
            ></div>
            <div
              class="col-span-2 row-span-6 col-start-4 border rounded-md bg-accent"
            ></div>
            <div
              class="col-span-3 row-span-2 row-start-5 border rounded-md bg-accent"
            ></div>
          </div>
        </div>

        <!-- Horizontal -->
        <div class="w-1/3">
          <p class="text-xs mb-0.5 text-accent-foreground">Horizontal</p>
          <div
            class="grid grid-cols-6 grid-rows-6 cursor-pointer gap-2 h-36 border p-2 rounded-md"
            :class="{
              'ring ring-primary': isPresetActive(
                RawQueryEditorLayout.horizontal
              ),
              'hover:ring': !isPresetActive(RawQueryEditorLayout.horizontal),
            }"
            @click="onSelectPreset(RawQueryEditorLayout.horizontal)"
          >
            <div
              class="col-span-3 row-span-6 border rounded-md bg-accent"
            ></div>
            <div
              class="col-span-3 row-span-6 col-start-4 border rounded-md bg-accent"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Custom Layouts -->
    <div data-settings-section="editor-custom-layouts">
      <div class="flex items-center justify-between mb-2">
        <h4
          class="text-sm font-medium leading-7 text-primary flex items-center gap-1"
        >
          <Icon name="hugeicons:layout-03" class="size-5!" /> Custom Layouts
        </h4>
        <Button
          size="xs"
          variant="outline"
          :disabled="!canAddLayout"
          @click="openCreateDialog"
          class="cursor-pointer"
        >
          <Icon name="hugeicons:add-01" class="size-3.5! mr-1" />
          Add Layout
        </Button>
      </div>

      <div
        v-if="appConfigStore.customLayouts.length === 0"
        class="text-sm text-muted-foreground px-1 py-3 text-center border border-dashed rounded-md"
      >
        No custom layouts yet. Click "Add Layout" to create one.
      </div>

      <div v-else class="grid grid-cols-3 gap-3 px-1">
        <div
          v-for="layout in appConfigStore.customLayouts"
          :key="layout.id"
          class="flex flex-col gap-1"
        >
          <div class="flex items-center justify-between">
            <p class="text-xs text-accent-foreground truncate flex-1">
              {{ layout.name }}
            </p>
            <div class="flex items-center gap-0.5">
              <Button
                size="xs"
                variant="ghost"
                @click.stop="openEditDialog(layout)"
                class="cursor-pointer h-5 w-5 p-0"
              >
                <Icon name="hugeicons:edit-02" class="size-3!" />
              </Button>
              <Button
                size="xs"
                variant="ghost"
                @click.stop="onDeleteLayout(layout.id)"
                class="cursor-pointer h-5 w-5 p-0"
              >
                <Icon name="hugeicons:delete-02" class="size-3!" />
              </Button>
            </div>
          </div>
          <div @click="appConfigStore.applyCustomLayout(layout.id)">
            <LayoutPreview
              :layout="layout"
              :isActive="
                appConfigStore.isUsingCustomLayout &&
                appConfigStore.activeCustomLayoutId === layout.id
              "
              class="h-36"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Code Editor Settings -->
    <div data-settings-section="editor-code-editor">
      <div class="flex items-center justify-between mb-2">
        <h4
          class="text-sm font-medium leading-7 text-primary flex items-center gap-1"
        >
          <Icon name="hugeicons:source-code-square" class="size-5!" /> Code
          Editor
        </h4>
        <Button
          size="xxs"
          variant="link"
          @click="appConfigStore.resetCodeEditorConfigs"
          class="cursor-pointer"
        >
          <Icon name="hugeicons:reload" class="size-3.5! mr-1" />
          Reset to Defaults
        </Button>
      </div>
      <div class="flex flex-col gap-3">
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Theme</p>
            <p class="text-xs text-muted-foreground">
              Color theme for syntax highlighting
            </p>
          </div>
          <Select
            size="xxs"
            @update:modelValue="
              appConfigStore.codeEditorConfigs.theme = $event as EditorTheme
            "
            :modelValue="appConfigStore.codeEditorConfigs.theme"
          >
            <SelectTrigger class="cursor-pointer">
              <SelectValue placeholder="Select theme" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Light Theme</SelectLabel>
                <SelectItem
                  class="cursor-pointer"
                  v-for="value in EditorThemeLight"
                  :value="value"
                >
                  {{ value }}
                  {{ value === DEFAULT_EDITOR_CONFIG.theme ? '(default)' : '' }}
                </SelectItem>

                <SelectSeparator />
                <SelectLabel>Dark Theme</SelectLabel>
                <SelectItem
                  class="cursor-pointer"
                  v-for="value in EditorThemeDark"
                  :value="value"
                >
                  {{ value }}
                  {{ value === EditorTheme.OrcaDark ? '(default)' : '' }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Font size</p>
            <p class="text-xs text-muted-foreground">
              Size of the text in the code editor
            </p>
          </div>
          <Select
            size="xxs"
            @update:modelValue="
              appConfigStore.codeEditorConfigs.fontSize = $event as number
            "
            :modelValue="appConfigStore.codeEditorConfigs.fontSize"
          >
            <SelectTrigger class="cursor-pointer">
              <SelectValue placeholder="Select font size" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  class="cursor-pointer"
                  v-for="value in EDITOR_FONT_SIZES"
                  :value="value"
                >
                  {{ value }} pt
                  {{
                    value === DEFAULT_EDITOR_CONFIG.fontSize ? '(default)' : ''
                  }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Mini map</p>
            <p class="text-xs text-muted-foreground">
              Show a miniature overview of the entire file
            </p>
          </div>
          <div class="flex items-center space-x-2">
            <Switch
              v-model="appConfigStore.codeEditorConfigs.showMiniMap"
              @update:modelValue="
                appConfigStore.codeEditorConfigs.showMiniMap = $event
              "
              id="airplane-mode"
              class="cursor-pointer"
            />
          </div>
        </div>
        <div class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <p class="text-sm">Indentation</p>
            <p class="text-xs text-muted-foreground">
              Show indentation guides in the editor
            </p>
          </div>
          <div class="flex items-center space-x-2">
            <Switch
              v-model="appConfigStore.codeEditorConfigs.indentation"
              @update:modelValue="
                appConfigStore.codeEditorConfigs.indentation = $event
              "
              id="airplane-mode"
              class="cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Layout Builder Dialog -->
    <LayoutBuilderDialog
      :open="isBuilderOpen"
      :editLayout="editingLayout"
      @update:open="isBuilderOpen = $event"
      @save="onSaveLayout"
    />
  </div>
</template>
