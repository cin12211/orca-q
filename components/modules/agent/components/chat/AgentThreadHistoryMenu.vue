<script setup lang="ts">
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

/** Opens an earlier thread from the chat header (the side panel has no list). */
interface ThreadRow {
  id: string;
  title: string;
  /** Agent and connection, e.g. "Claude Code · SINON:test". */
  preview: string;
  updatedAt: string;
}

const props = defineProps<{
  threads: ThreadRow[];
  activeId: string;
}>();

const emit = defineEmits<{
  open: [threadId: string];
}>();

dayjs.extend(relativeTime);

const open = ref(false);
const search = ref('');

const shown = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return props.threads;
  return props.threads.filter(thread =>
    `${thread.title} ${thread.preview}`.toLowerCase().includes(query)
  );
});

const choose = (threadId: string) => {
  open.value = false;
  search.value = '';
  if (threadId !== props.activeId) emit('open', threadId);
};
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        size="iconSm"
        variant="ghost"
        class="text-muted-foreground"
        aria-label="Thread history"
        title="Thread history"
      >
        <Icon name="hugeicons:clock-01" class="size-4!" />
      </Button>
    </PopoverTrigger>

    <PopoverContent align="end" class="w-72 overflow-hidden p-0">
      <div class="flex items-center gap-2 border-b px-3">
        <Icon
          name="hugeicons:search-01"
          class="size-3.5! shrink-0 text-muted-foreground"
        />
        <input
          v-model="search"
          type="text"
          placeholder="Search threads…"
          class="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div class="max-h-80 overflow-y-auto p-1">
        <p
          v-if="!shown.length"
          class="py-6 text-center text-xs text-muted-foreground"
        >
          {{ threads.length ? 'No thread matches.' : 'No threads yet.' }}
        </p>
        <button
          v-for="thread in shown"
          :key="thread.id"
          type="button"
          class="flex w-full flex-col items-start gap-0.5 rounded-md px-2.5 py-1.5 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          :class="thread.id === activeId ? 'bg-accent/60' : ''"
          @click="choose(thread.id)"
        >
          <span class="flex w-full min-w-0 items-center gap-2">
            <span class="min-w-0 flex-1 truncate text-sm">
              {{ thread.title }}
            </span>
            <Icon
              v-if="thread.id === activeId"
              name="hugeicons:tick-02"
              class="size-3.5! shrink-0 text-primary"
            />
          </span>
          <span class="flex w-full min-w-0 gap-1 text-xs text-muted-foreground">
            <span v-if="thread.preview" class="min-w-0 truncate">
              {{ thread.preview }} ·
            </span>
            <span class="shrink-0">{{
              dayjs(thread.updatedAt).fromNow()
            }}</span>
          </span>
        </button>
      </div>
    </PopoverContent>
  </Popover>
</template>
