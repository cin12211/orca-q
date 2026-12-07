<script setup lang="ts">
import { AgentChatContainer } from '~/components/modules/agent/containers';
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';

const appConfigStore = useAppConfigStore();
const agentStore = useAgentStore();

const view = computed(() => appConfigStore.secondarySidebarView);
// Mount the chat only once it was opened, then keep it alive.
const hasOpenedAgent = ref(view.value === 'agent');

watch(view, next => {
  if (next === 'agent') hasOpenedAgent.value = true;
});
</script>

<template>
  <div
    class="flex h-full w-full flex-col"
    :class="view === 'agent' ? 'bg-background' : ''"
  >
    <div class="flex h-9 shrink-0 items-center gap-1 border-b px-2">
      <Button
        size="xs"
        :variant="view === 'preview' ? 'secondary' : 'ghost'"
        @click="appConfigStore.secondarySidebarView = 'preview'"
      >
        <Icon name="hugeicons:view" class="size-3.5!" />
        Row detail
      </Button>
      <Button
        size="xs"
        :variant="view === 'agent' ? 'secondary' : 'ghost'"
        @click="appConfigStore.secondarySidebarView = 'agent'"
      >
        <Icon name="hugeicons:ai-chat-02" class="size-3.5!" />
        AI chat
      </Button>
      <div class="flex-1" />
      <Tooltip v-if="view === 'agent'">
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            @click="agentStore.startNewChat()"
          >
            <Icon name="hugeicons:quill-write-02" class="size-4!" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>New chat</TooltipContent>
      </Tooltip>
    </div>

    <!-- Row preview teleports here; keep it mounted while chat is shown. -->
    <div
      v-show="view === 'preview'"
      id="preview-select-row"
      class="flex min-h-0 w-full flex-1 flex-col"
    />
    <AgentChatContainer
      v-if="hasOpenedAgent"
      v-show="view === 'agent'"
      compact
      class="min-h-0 flex-1"
    />
  </div>
</template>
