<script setup lang="ts">
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorName,
  ModelSelectorTrigger,
} from '@/components/ai-elements/model-selector';
import { AiAgentKind, AiModelTestStatus } from '~/core/types/ai.types';
import type { AgentModelOption } from '../../types/model-picker.types';

const props = defineProps<{
  options: AgentModelOption[];
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  select: [option: AgentModelOption];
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
      (option.kind === AiAgentKind.Cli || option.modelId === props.modelId) &&
      (option.kind !== AiAgentKind.Cli ||
        option.modelId === (props.modelId || 'default'))
  )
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
  <ModelSelector v-model:open="open">
    <ModelSelectorTrigger as-child>
      <Button
        variant="ghost"
        size="xs"
        class="max-w-56 gap-1.5 text-muted-foreground"
        :disabled="disabled"
      >
        <Icon
          :name="current?.icon ?? 'hugeicons:ai-brain-01'"
          class="size-3.5!"
        />
        <span class="truncate">
          {{ current ? current.label : 'Choose a model' }}
        </span>
        <span
          v-if="current?.kind === AiAgentKind.Cli"
          class="rounded border px-1 text-[10px] leading-4"
          >CLI</span
        >
        <Icon name="hugeicons:arrow-down-01" class="size-3!" />
      </Button>
    </ModelSelectorTrigger>

    <ModelSelectorContent title="Choose a model" class="sm:max-w-md">
      <ModelSelectorInput placeholder="Search models and agents…" />
      <ModelSelectorList>
        <ModelSelectorEmpty>No model found.</ModelSelectorEmpty>
        <ModelSelectorGroup
          v-for="group in groups"
          :key="group.id"
          :heading="group.label"
        >
          <ModelSelectorItem
            v-for="option in group.items"
            :key="option.key"
            :value="option.key"
            class="gap-2"
            @select="choose(option)"
          >
            <Icon :name="option.icon" class="size-4! shrink-0" />
            <ModelSelectorName class="truncate">{{
              option.label
            }}</ModelSelectorName>
            <span
              class="ml-auto rounded border px-1 text-[10px] leading-4 text-muted-foreground"
              >{{ option.kind === AiAgentKind.Cli ? 'CLI' : 'API' }}</span
            >
            <span
              v-if="option.kind === AiAgentKind.Api"
              class="size-1.5 rounded-full"
              :class="statusClass(option.testStatus)"
            />
            <Icon
              v-if="option.key === current?.key"
              name="hugeicons:tick-02"
              class="size-3.5!"
            />
          </ModelSelectorItem>
        </ModelSelectorGroup>
      </ModelSelectorList>
      <div class="border-t p-1.5">
        <Button
          variant="ghost"
          size="xs"
          class="w-full justify-start"
          @click="
            open = false;
            emit('manage');
          "
        >
          <Icon name="hugeicons:settings-02" class="size-3.5!" />
          Manage providers and local agents
        </Button>
      </div>
    </ModelSelectorContent>
  </ModelSelector>
</template>
