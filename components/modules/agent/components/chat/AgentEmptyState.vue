<script setup lang="ts">
import { Suggestion } from '@/components/ai-elements/suggestion';

export type AgentEmptyStateKind =
  | 'loading'
  | 'web-runtime'
  | 'no-provider'
  | 'welcome';

defineProps<{
  kind: AgentEmptyStateKind;
  connectionName?: string;
  suggestions?: string[];
}>();

const emit = defineEmits<{
  scan: [];
  'add-provider': [];
  suggest: [text: string];
}>();
</script>

<template>
  <div class="flex h-full w-full flex-col overflow-y-auto px-6 py-10">
    <div
      class="m-auto flex w-full max-w-xl flex-col items-center justify-center gap-4 text-center"
    >
      <template v-if="kind === 'loading'">
        <Icon
          name="hugeicons:loading-03"
          class="size-5! animate-spin text-muted-foreground"
        />
      </template>

      <template v-else-if="kind === 'web-runtime'">
        <Icon name="hugeicons:ai-lock" class="size-8! text-muted-foreground" />
        <div class="space-y-1 max-w-sm">
          <h3 class="text-sm font-medium">
            AI is available in the desktop app
          </h3>
          <p class="text-xs text-muted-foreground">
            AI chat keeps its memory and runs local agents on your own machine,
            so it is turned off in the web version. Use the OrcaQ desktop app or
            run OrcaQ locally with npx.
          </p>
        </div>
      </template>

      <template v-else-if="kind === 'no-provider'">
        <img
          src="/logo-8-bits.svg"
          alt="OrcaQ"
          class="size-16 select-none dark:invert"
        />
        <div class="space-y-1 max-w-sm">
          <h3 class="text-sm font-medium">Connect an AI to start chatting</h3>
          <p class="text-xs text-muted-foreground">
            Use an AI tool already on this machine (Claude Code, Codex…) or add
            a provider with your own API key.
          </p>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" variant="outline" @click="emit('scan')">
            <Icon name="hugeicons:ai-scan" class="size-4!" />
            Find AI tools on this machine
          </Button>
          <Button size="sm" @click="emit('add-provider')">
            <Icon name="hugeicons:add-01" class="size-4!" />
            Add provider
          </Button>
        </div>
      </template>

      <template v-else>
        <img
          src="/logo-8-bits.svg"
          alt="OrcaQ"
          class="size-16 select-none dark:invert"
        />
        <div class="space-y-1 max-w-sm">
          <h3 class="text-sm font-medium">Ask about your database</h3>
          <p class="text-xs text-muted-foreground">
            <template v-if="connectionName">
              Working on <span class="font-medium">{{ connectionName }}</span
              >.
            </template>
            Queries that change data always ask before they run.
          </p>
        </div>
        <div
          v-if="suggestions?.length"
          class="flex max-w-xl flex-wrap justify-center gap-2"
        >
          <Suggestion
            v-for="item in suggestions"
            :key="item"
            :suggestion="item"
            class="h-auto max-w-full whitespace-normal py-1.5 text-center text-xs"
            @click="emit('suggest', item)"
          />
        </div>
      </template>
    </div>
  </div>
</template>
