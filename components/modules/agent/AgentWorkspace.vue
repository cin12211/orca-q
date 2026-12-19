<script setup lang="ts">
import { useAgentStore } from '~/core/stores/agentStore';
import { AgentChatContainer } from './containers';

const agentStore = useAgentStore();

const isEditingTitle = ref(false);
const editedTitle = ref('');
const titleInputRef = ref<HTMLInputElement | null>(null);

const title = computed(
  () => agentStore.activeHistory.value?.title ?? 'New chat'
);
const agentLabel = computed(() => agentStore.activeHistory.value?.agentLabel);

const startEditTitle = async () => {
  if (!agentStore.activeHistory.value) return;
  editedTitle.value = title.value;
  isEditingTitle.value = true;
  await nextTick();
  titleInputRef.value?.select();
};

const saveTitle = async () => {
  if (!isEditingTitle.value) return;
  isEditingTitle.value = false;
  const next = editedTitle.value.trim();
  const thread = agentStore.activeHistory.value;
  if (thread && next && next !== thread.title) {
    await agentStore.renameHistory(thread.id, next);
  }
};
</script>

<template>
  <section class="flex h-full min-h-0 flex-col bg-background">
    <header
      class="flex h-10 shrink-0 items-center justify-between gap-2 border-b px-4"
    >
      <div class="flex min-w-0 items-center gap-2">
        <Icon name="hugeicons:robotic" class="size-4! text-muted-foreground" />
        <input
          v-if="isEditingTitle"
          ref="titleInputRef"
          v-model="editedTitle"
          class="h-6 min-w-0 rounded border bg-transparent px-1.5 text-sm outline-none"
          @keydown.enter.prevent="saveTitle"
          @keydown.esc.prevent="isEditingTitle = false"
          @blur="saveTitle"
        />
        <button
          v-else
          type="button"
          class="truncate text-sm font-medium"
          :class="
            agentStore.activeHistory.value ? 'cursor-text' : 'cursor-default'
          "
          @dblclick="startEditTitle"
        >
          {{ title }}
        </button>
        <Badge v-if="agentLabel" variant="outline" class="text-[10px]">
          {{ agentLabel }}
        </Badge>
      </div>
      <Tooltip>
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
    </header>

    <AgentChatContainer class="min-h-0 flex-1" />
  </section>
</template>
