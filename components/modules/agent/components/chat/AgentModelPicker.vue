<script setup lang="ts">
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  AiAgentKind,
  AiModelTestStatus,
  AiReasoningEffort,
} from '~/core/types/ai.types';
import { AGENT_EFFORT_OPTIONS } from '../../constants/reasoning-effort';
import type { AgentModelOption } from '../../types/model-picker.types';

/**
 * One compact button for the model and its effort ("Sonnet 5.5 High"). It
 * opens a popover with the effort levels on top and the models below.
 */
const props = defineProps<{
  options: AgentModelOption[];
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  effort: AiReasoningEffort;
  /** False when the selected model has no effort control. */
  effortSupported: boolean;
  /** Levels the selected model accepts; all are offered when absent. */
  effortLevels?: AiReasoningEffort[];
  disabled?: boolean;
}>();

const emit = defineEmits<{
  select: [option: AgentModelOption];
  'update:effort': [value: AiReasoningEffort];
  manage: [];
}>();

const open = ref(false);

const groups = computed(() => {
  const map = new Map<string, { label: string; items: AgentModelOption[] }>();
  for (const option of props.options) {
    const group = map.get(option.groupId) ?? {
      label: option.groupLabel,
      items: [],
    };
    group.items.push(option);
    map.set(option.groupId, group);
  }
  return [...map.entries()].map(([id, group]) => ({ id, ...group }));
});

const current = computed(() =>
  props.options.find(
    option =>
      option.kind === props.kind &&
      option.providerId === props.providerId &&
      option.modelId ===
        (option.kind === AiAgentKind.Cli
          ? props.modelId || 'default'
          : props.modelId)
  )
);

const effortOptions = computed(() =>
  props.effortLevels
    ? AGENT_EFFORT_OPTIONS.filter(
        option =>
          option.value === AiReasoningEffort.Auto ||
          props.effortLevels?.includes(option.value)
      )
    : AGENT_EFFORT_OPTIONS
);

const effortLabel = computed(() =>
  props.effortSupported
    ? (AGENT_EFFORT_OPTIONS.find(option => option.value === props.effort)
        ?.label ?? 'Auto')
    : undefined
);

const choose = (option: AgentModelOption) => {
  emit('select', option);
  open.value = false;
};

const statusClass = (status?: AiModelTestStatus) =>
  status === AiModelTestStatus.Ok
    ? 'bg-emerald-500'
    : status === AiModelTestStatus.Failed
      ? 'bg-destructive'
      : 'bg-muted-foreground/30';
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        variant="ghost"
        size="xs"
        class="h-8 max-w-72 gap-1.5 rounded-full px-3 text-[13px] font-medium"
        :disabled="disabled"
        :title="current?.detail ?? current?.label"
      >
        <span class="truncate">
          {{ current ? current.shortLabel : 'Choose a model' }}
        </span>
        <span
          v-if="effortLabel"
          class="shrink-0 font-normal text-muted-foreground"
        >
          {{ effortLabel }}
        </span>
        <Icon
          name="hugeicons:arrow-down-01"
          class="size-3! shrink-0 text-muted-foreground"
        />
      </Button>
    </PopoverTrigger>

    <PopoverContent align="end" side="top" class="w-80 overflow-hidden p-0">
      <div v-if="effortSupported" class="flex flex-col gap-1.5 border-b p-2.5">
        <p class="px-0.5 text-[11px] font-medium text-muted-foreground">
          Effort
        </p>
        <div class="flex gap-1 rounded-lg bg-muted p-0.5">
          <button
            v-for="option in effortOptions"
            :key="option.value"
            type="button"
            class="flex-1 rounded-md px-2 py-1 text-xs transition-colors"
            :class="
              option.value === effort
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            "
            :title="option.description"
            @click="emit('update:effort', option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <Command class="rounded-none">
        <CommandInput placeholder="Search models and agents…" />
        <CommandList class="max-h-72">
          <CommandEmpty>No model found.</CommandEmpty>
          <CommandGroup
            v-for="group in groups"
            :key="group.id"
            :heading="group.label"
          >
            <CommandItem
              v-for="option in group.items"
              :key="option.key"
              :value="option.key"
              class="gap-2"
              @select="choose(option)"
            >
              <Icon :name="option.icon" class="size-4! shrink-0" />
              <span class="truncate">{{ option.rowLabel }}</span>
              <span
                v-if="option.detail"
                class="truncate text-xs text-muted-foreground"
                >{{ option.detail }}</span
              >
              <span
                v-if="option.kind === AiAgentKind.Api"
                class="ml-auto size-1.5 shrink-0 rounded-full"
                :class="statusClass(option.testStatus)"
              />
              <Icon
                v-if="option.key === current?.key"
                name="hugeicons:tick-02"
                class="size-3.5! shrink-0"
                :class="option.kind === AiAgentKind.Api ? '' : 'ml-auto'"
              />
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>

      <div class="border-t p-1">
        <Button
          variant="ghost"
          size="xs"
          class="w-full justify-start text-muted-foreground"
          @click="
            open = false;
            emit('manage');
          "
        >
          <Icon name="hugeicons:settings-02" class="size-3.5!" />
          Manage providers and local agents
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
