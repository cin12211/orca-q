<script setup lang="ts">
import { getAiProviderTemplate } from '~/core/constants/ai-provider-templates';
import { hasApiKeyOrLocal } from '~/core/helpers/ai-provider';
import type { AiProviderTemplateId } from '~/core/types/ai.types';
import { useAiProviderSettings } from '../../hooks/useAiProviderSettings';
import AiProviderDetail from './AiProviderDetail.vue';
import AiProviderTemplatePicker from './AiProviderTemplatePicker.vue';

const {
  providers,
  fetchingProviderId,
  fetchMessage,
  addProvider,
  removeProvider,
  moveProvider,
  updateProvider,
  setApiKey,
  fetchModels,
  addModel,
  removeModel,
  toggleModel,
  editModelMetadata,
  testModel,
  isTesting,
} = useAiProviderSettings();

const selectedId = ref<string | null>(providers.value[0]?.id ?? null);
const isPicking = ref(providers.value.length === 0);

const selected = computed(
  () =>
    providers.value.find(provider => provider.id === selectedId.value) ?? null
);

const onPick = (templateId: AiProviderTemplateId) => {
  const provider = addProvider(templateId);
  selectedId.value = provider.id;
  isPicking.value = false;
};

const onRemove = (providerId: string) => {
  removeProvider(providerId);
  selectedId.value = providers.value[0]?.id ?? null;
  if (!providers.value.length) isPicking.value = true;
};
</script>

<template>
  <div class="flex min-h-0 gap-3">
    <aside class="flex w-48 shrink-0 flex-col gap-1">
      <button
        v-for="(provider, index) in providers"
        :key="provider.id"
        type="button"
        class="group flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm cursor-pointer hover:bg-accent"
        :class="provider.id === selectedId && !isPicking ? 'bg-accent' : ''"
        @click="
          selectedId = provider.id;
          isPicking = false;
        "
      >
        <Icon
          :name="getAiProviderTemplate(provider.templateId).icon"
          class="size-4! shrink-0"
        />
        <span
          class="flex-1 truncate"
          :class="provider.enabled ? '' : 'text-muted-foreground line-through'"
        >
          {{ provider.label }}
        </span>
        <span
          class="size-1.5 shrink-0 rounded-full"
          :class="
            hasApiKeyOrLocal(provider) ? 'bg-emerald-500' : 'bg-amber-500'
          "
          :title="hasApiKeyOrLocal(provider) ? 'Ready' : 'Needs an API key'"
        />
        <span class="hidden items-center group-hover:flex">
          <Icon
            v-if="index > 0"
            name="hugeicons:arrow-up-01"
            class="size-3.5! text-muted-foreground"
            @click.stop="moveProvider(provider.id, -1)"
          />
          <Icon
            v-if="index < providers.length - 1"
            name="hugeicons:arrow-down-01"
            class="size-3.5! text-muted-foreground"
            @click.stop="moveProvider(provider.id, 1)"
          />
        </span>
      </button>
      <Button
        size="sm"
        variant="outline"
        class="mt-1"
        @click="isPicking = true"
      >
        <Icon name="hugeicons:add-01" class="size-4!" /> Add provider
      </Button>
    </aside>

    <div class="min-w-0 flex-1 rounded-md border p-3">
      <AiProviderTemplatePicker
        v-if="isPicking || !selected"
        @pick="onPick"
        @cancel="isPicking = false"
      />
      <AiProviderDetail
        v-else
        :key="selected.id"
        :provider="selected"
        :is-fetching="fetchingProviderId === selected.id"
        :fetch-message="fetchMessage[selected.id]"
        :is-testing="modelId => isTesting(selected!.id, modelId)"
        @update="patch => updateProvider(selected!.id, patch)"
        @set-key="value => setApiKey(selected!.id, value)"
        @remove="onRemove(selected.id)"
        @fetch-models="fetchModels(selected.id)"
        @add-model="modelId => addModel(selected!.id, modelId)"
        @remove-model="modelId => removeModel(selected!.id, modelId)"
        @toggle-model="
          (modelId, enabled) => toggleModel(selected!.id, modelId, enabled)
        "
        @test-model="modelId => testModel(selected!.id, modelId)"
        @edit-model="
          (modelId, patch) => editModelMetadata(selected!.id, modelId, patch)
        "
      />
    </div>
  </div>
</template>
