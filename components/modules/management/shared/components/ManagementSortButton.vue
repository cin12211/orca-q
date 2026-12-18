<script setup lang="ts">
import type {
  TreeSortOptions,
  TreeSortOrder,
} from '~/components/base/tree-folder/types';
import { SIDEBAR_SORT_MAX_DEPTH } from '../utils';

interface Props {
  /** Offer the data order as a choice (off for lists with no meaningful order). */
  allowOriginal?: boolean;
  /** Show the tree settings: folders first and how many levels are sorted. */
  tree?: boolean;
}

enum DepthMode {
  All = 'all',
  Limited = 'limited',
}

const props = withDefaults(defineProps<Props>(), {
  allowOriginal: true,
  tree: false,
});

const sort = defineModel<TreeSortOptions>({
  default: () => ({ order: null, foldersFirst: true, depth: null }),
});

const ORDER_OPTIONS = [
  {
    value: null,
    icon: 'hugeicons:sorting-05',
    label: 'Original order',
  },
  { value: 'asc', icon: 'hugeicons:sorting-a-z-01', label: 'Name A → Z' },
  { value: 'desc', icon: 'hugeicons:sorting-z-a-01', label: 'Name Z → A' },
] as const satisfies ReadonlyArray<{
  value: TreeSortOrder;
  icon: string;
  label: string;
}>;

const orderOptions = computed(() =>
  ORDER_OPTIONS.filter(option => props.allowOriginal || option.value !== null)
);

const current = computed(
  () =>
    ORDER_OPTIONS.find(option => option.value === sort.value.order) ??
    ORDER_OPTIONS[0]
);

const isSorted = computed(() => sort.value.order !== null);

const depthMode = computed(() =>
  sort.value.depth === null ? DepthMode.All : DepthMode.Limited
);

const triggerLabel = computed(() => {
  if (!isSorted.value) return current.value.label;
  if (!props.tree || sort.value.depth === null) return current.value.label;

  const levels = sort.value.depth === 1 ? 'level' : 'levels';
  return `${current.value.label} · first ${sort.value.depth} ${levels}`;
});

const update = (patch: Partial<TreeSortOptions>) => {
  sort.value = { ...sort.value, ...patch };
};

const clampDepth = (value: unknown) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;

  return Math.min(Math.max(Math.round(parsed), 1), SIDEBAR_SORT_MAX_DEPTH);
};

const onDepthModeChange = (mode: unknown) => {
  update({
    depth: mode === DepthMode.Limited ? (sort.value.depth ?? 1) : null,
  });
};

const onDepthInput = (value: string | number) => {
  update({ depth: clampDepth(value) });
};
</script>

<template>
  <Tooltip>
    <Popover>
      <PopoverTrigger as-child>
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            :aria-label="`Sort: ${triggerLabel}`"
            data-testid="sidebar-sort-button"
          >
            <Icon
              :name="current.icon"
              class="size-4! min-w-4"
              :class="{ 'text-primary': isSorted }"
            />
          </Button>
        </TooltipTrigger>
      </PopoverTrigger>
      <TooltipContent>{{ triggerLabel }}</TooltipContent>

      <PopoverContent
        align="end"
        class="w-60 p-1.5"
        data-testid="sidebar-sort-popover"
      >
        <p class="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">
          Sort by
        </p>

        <div role="radiogroup" aria-label="Sort by" class="flex flex-col">
          <button
            v-for="option in orderOptions"
            :key="option.label"
            type="button"
            role="radio"
            :aria-checked="sort.order === option.value"
            class="flex h-7 items-center gap-2 rounded-sm px-2 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
            @click="update({ order: option.value })"
          >
            <Icon :name="option.icon" class="size-4! min-w-4" />
            <span class="flex-1">{{ option.label }}</span>
            <Icon
              v-if="sort.order === option.value"
              name="hugeicons:tick-02"
              class="size-4! min-w-4 text-primary"
            />
          </button>
        </div>

        <template v-if="tree">
          <Separator class="my-1.5" />

          <div
            class="flex flex-col gap-2 px-2 py-1"
            :class="{ 'opacity-50': !isSorted }"
          >
            <label
              class="flex items-center justify-between gap-2 text-sm"
              for="sidebar-sort-folders-first"
            >
              Folders first
              <Switch
                id="sidebar-sort-folders-first"
                :model-value="sort.foldersFirst"
                :disabled="!isSorted"
                @update:model-value="update({ foldersFirst: !!$event })"
              />
            </label>

            <div class="flex flex-col gap-1.5">
              <span class="text-xs font-medium text-muted-foreground">
                Apply to
              </span>
              <RadioGroup
                :model-value="depthMode"
                :disabled="!isSorted"
                class="gap-1.5"
                @update:model-value="onDepthModeChange"
              >
                <label class="flex items-center gap-2 text-sm">
                  <RadioGroupItem :value="DepthMode.All" />
                  All levels
                </label>
                <label class="flex items-center gap-2 text-sm">
                  <RadioGroupItem :value="DepthMode.Limited" />
                  First
                  <Input
                    type="number"
                    :min="1"
                    :max="SIDEBAR_SORT_MAX_DEPTH"
                    :model-value="sort.depth ?? 1"
                    :disabled="!isSorted || depthMode === DepthMode.All"
                    aria-label="Number of levels to sort"
                    class="h-6 w-12 px-1.5 text-center text-sm"
                    @update:model-value="onDepthInput"
                  />
                  {{ (sort.depth ?? 1) === 1 ? 'level' : 'levels' }}
                </label>
              </RadioGroup>
            </div>
          </div>
        </template>
      </PopoverContent>
    </Popover>
  </Tooltip>
</template>
