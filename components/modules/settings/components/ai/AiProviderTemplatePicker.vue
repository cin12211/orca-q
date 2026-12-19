<script setup lang="ts">
import { AI_PROVIDER_TEMPLATES } from '~/core/constants/ai-provider-templates';
import type { AiProviderTemplateId } from '~/core/types/ai.types';

const emit = defineEmits<{
  pick: [templateId: AiProviderTemplateId];
  cancel: [];
}>();
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between">
      <div class="flex flex-col gap-0.5">
        <p class="text-sm">Add a provider</p>
        <p class="text-xs text-muted-foreground">
          Pick a template to prefill the endpoint, or start from Custom.
        </p>
      </div>
      <Button size="xs" variant="ghost" @click="emit('cancel')">Cancel</Button>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <button
        v-for="template in AI_PROVIDER_TEMPLATES"
        :key="template.id"
        type="button"
        class="flex items-start gap-2 rounded-md border px-3 py-2 text-left hover:bg-accent cursor-pointer"
        @click="emit('pick', template.id)"
      >
        <Icon :name="template.icon" class="mt-0.5 size-4! shrink-0" />
        <span class="flex min-w-0 flex-col gap-0.5">
          <span class="text-sm">{{ template.name }}</span>
          <span class="text-xs text-muted-foreground line-clamp-2">
            {{ template.description }}
          </span>
        </span>
      </button>
    </div>
  </div>
</template>
