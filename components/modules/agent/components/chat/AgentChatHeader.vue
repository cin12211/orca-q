<script setup lang="ts">
import AgentThreadHistoryMenu from './AgentThreadHistoryMenu.vue';

const props = defineProps<{
  title: string;
  /** A saved thread can be renamed; a new chat cannot. */
  canRename?: boolean;
  attachmentCount: number;
  attachmentsOpen?: boolean;
  /** Narrow layout for the right-side panel. */
  compact?: boolean;
  /** Earlier threads, listed in the side panel's history menu. */
  threads?: { id: string; title: string; preview: string; updatedAt: string }[];
  activeThreadId?: string;
}>();

const emit = defineEmits<{
  rename: [title: string];
  newThread: [];
  openThread: [threadId: string];
  toggleAttachments: [];
}>();

const isEditing = ref(false);
const draft = ref('');
const inputRef = ref<HTMLInputElement | null>(null);

const startEdit = async () => {
  if (!props.canRename) return;
  draft.value = props.title;
  isEditing.value = true;
  await nextTick();
  inputRef.value?.select();
};

const save = () => {
  if (!isEditing.value) return;
  isEditing.value = false;
  const next = draft.value.trim();
  if (next && next !== props.title) emit('rename', next);
};
</script>

<template>
  <header
    class="flex shrink-0 items-center justify-between gap-3 border-b border-border/60"
    :class="compact ? 'h-9 px-3' : 'h-10 px-4'"
  >
    <div class="flex min-w-0 items-center gap-2">
      <Icon
        name="hugeicons:bubble-chat"
        class="size-4! shrink-0 text-muted-foreground"
      />
      <input
        v-if="isEditing"
        ref="inputRef"
        v-model="draft"
        class="h-6 min-w-0 rounded-md border bg-transparent px-2 text-sm outline-none"
        @keydown.enter.prevent="save"
        @keydown.esc.prevent="isEditing = false"
        @blur="save"
      />
      <button
        v-else
        type="button"
        class="truncate text-left text-sm font-medium"
        :class="canRename ? 'cursor-text' : 'cursor-default'"
        :title="canRename ? 'Double-click to rename' : undefined"
        @dblclick="startEdit"
      >
        {{ title }}
      </button>
    </div>

    <div class="flex shrink-0 items-center gap-1">
      <!-- The side panel has no thread list of its own. -->
      <AgentThreadHistoryMenu
        v-if="compact"
        :threads="threads ?? []"
        :active-id="activeThreadId ?? ''"
        @open="emit('openThread', $event)"
      />
      <Button
        size="xxs"
        variant="outline"
        class="font-normal"
        :aria-label="compact ? 'New thread' : undefined"
        @click="emit('newThread')"
      >
        <Icon name="hugeicons:add-01" class="size-3.5!" />
        <template v-if="!compact">New thread</template>
      </Button>
      <!-- Open, the panel has its own close button. -->
      <Tooltip v-if="!attachmentsOpen">
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            class="relative text-muted-foreground"
            aria-label="Show attachments"
            @click="emit('toggleAttachments')"
          >
            <Icon name="hugeicons:sidebar-right" class="size-4!" />
            <span
              v-if="attachmentCount"
              class="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary"
            />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          Show attachments
          <template v-if="attachmentCount"> ({{ attachmentCount }})</template>
        </TooltipContent>
      </Tooltip>
    </div>
  </header>
</template>
