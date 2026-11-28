<script setup lang="ts">
import { cn } from '@/lib/utils';
import { listSelectableApiModels } from '~/core/helpers/ai-provider';
import { useAppConfigStore } from '~/core/stores/appConfigStore';

const props = defineProps<{
  provider: string;
  model: string;
  class?: string;
}>();

const emit = defineEmits<{
  (e: 'update:provider', value: string): void;
  (e: 'update:model', value: string): void;
}>();

const appConfigStore = useAppConfigStore();

const DELIMITER = '::';

const groups = computed(() => {
  const byProvider = new Map<
    string,
    { id: string; label: string; models: { value: string; label: string }[] }
  >();

  for (const { provider, model } of listSelectableApiModels(
    appConfigStore.aiProviders
  )) {
    const group = byProvider.get(provider.id) ?? {
      id: provider.id,
      label: provider.label,
      models: [],
    };
    group.models.push({
      value: `${provider.id}${DELIMITER}${model.id}`,
      label: model.label || model.id,
    });
    byProvider.set(provider.id, group);
  }

  return [...byProvider.values()];
});

const selectedModelFull = computed({
  get: () => `${props.provider}${DELIMITER}${props.model}`,
  set: (val: string) => {
    const index = val.indexOf(DELIMITER);
    const providerId = val.slice(0, index);
    const modelId = val.slice(index + DELIMITER.length);
    if (!providerId || !modelId) return;

    if (props.provider !== providerId) emit('update:provider', providerId);
    if (props.model !== modelId) emit('update:model', modelId);
  },
});

const currentModelDisplay = computed(() => {
  const group = groups.value.find(entry => entry.id === props.provider);
  return group ? `${group.label} / ${props.model}` : 'Select model';
});
</script>

<template>
  <Select v-model="selectedModelFull" size="xxs">
    <SelectTrigger size="sm" :class="cn('w-full', props.class)">
      <SelectValue :placeholder="currentModelDisplay" />
    </SelectTrigger>

    <SelectContent>
      <template v-for="(group, index) in groups" :key="group.id">
        <SelectGroup>
          <SelectLabel size="xxs">{{ group.label }}</SelectLabel>
          <SelectItem
            v-for="model in group.models"
            :key="model.value"
            :value="model.value"
            size="xxs"
            class="cursor-pointer"
          >
            {{ model.label }}
          </SelectItem>
        </SelectGroup>
        <SelectSeparator v-if="index < groups.length - 1" />
      </template>
    </SelectContent>
  </Select>
</template>
