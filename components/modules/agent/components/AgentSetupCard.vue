<script setup lang="ts">
import { useSettingsModal } from '~/core/contexts/useSettingsModal';
import type { AiProviderConfig } from '~/core/types/ai.types';

defineProps<{
  currentProvider?: AiProviderConfig;
}>();

const { openSettings } = useSettingsModal();
</script>

<template>
  <div
    class="mx-auto flex max-w-xl flex-col items-center rounded-2xl border bg-background/90 px-8 py-10 text-center shadow-sm"
  >
    <h2 class="text-xl font-medium tracking-tight">
      <Icon name="lucide:key-round" class="size-4! text-muted-foreground" />

      {{
        currentProvider
          ? `Connect ${currentProvider.label}`
          : 'Add an AI provider'
      }}
    </h2>
    <p class="mt-2 text-sm leading-6 text-muted-foreground">
      Add an API key in Settings so the agent can answer questions, inspect
      schema context, and keep chat history in this workspace.
    </p>

    <Button
      variant="outline"
      size="sm"
      class="mt-6 rounded-2xl"
      @click="openSettings('Agent')"
    >
      <Icon name="lucide:settings-2" class="size-4" />
      Open Agent Settings
    </Button>
  </div>
</template>
