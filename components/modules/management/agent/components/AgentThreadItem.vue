<script setup lang="ts">
import type { AgentHistoryRow } from '~/core/stores/agentStore';
import { AGENT_THREAD_DRAG_TYPE } from '../constants';

const props = defineProps<{
  row: AgentHistoryRow;
  active?: boolean;
  running?: boolean;
  editing?: boolean;
  /** Extra left padding for threads listed under a project. */
  nested?: boolean;
}>();

const emit = defineEmits<{
  open: [threadId: string];
  rename: [threadId: string, title: string];
  'start-rename': [threadId: string];
  'cancel-rename': [];
  delete: [threadId: string];
  contextmenu: [row: AgentHistoryRow];
}>();

const draft = ref('');
const inputRef = useTemplateRef<HTMLInputElement>('inputRef');

const onDragStart = (event: DragEvent) => {
  if (!event.dataTransfer || props.editing) return;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(AGENT_THREAD_DRAG_TYPE, props.row.id);
  event.dataTransfer.setData('text/plain', props.row.title);
};

const submitRename = () => {
  if (!props.editing) return;
  emit('rename', props.row.id, draft.value);
};

watch(
  () => props.editing,
  async editing => {
    if (!editing) return;
    draft.value = props.row.title;
    await nextTick();
    inputRef.value?.focus();
    inputRef.value?.select();
  },
  { immediate: true }
);
</script>

<template>
  <div
    class="group flex h-7 cursor-pointer items-center gap-1.5 rounded-md pr-1 text-sm hover:bg-accent"
    :class="[active ? 'bg-accent font-medium' : '', nested ? 'pl-7' : 'pl-2']"
    :draggable="!editing"
    :data-thread-id="row.id"
    :title="row.preview ? `${row.title} · ${row.preview}` : row.title"
    @click="!editing && emit('open', row.id)"
    @dblclick.stop="emit('start-rename', row.id)"
    @contextmenu="emit('contextmenu', row)"
    @dragstart="onDragStart"
  >
    <input
      v-if="editing"
      ref="inputRef"
      v-model="draft"
      class="h-6 min-w-0 flex-1 rounded border bg-background px-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
      aria-label="Thread name"
      @click.stop
      @keydown.enter.prevent="submitRename"
      @keydown.esc.prevent="emit('cancel-rename')"
      @blur="submitRename"
    />
    <span v-else class="min-w-0 flex-1 truncate">{{ row.title }}</span>

    <Icon
      v-if="running && !editing"
      name="hugeicons:loading-03"
      class="size-3.5! shrink-0 animate-spin text-muted-foreground"
      aria-label="Answering"
      data-testid="agent-thread-running"
    />

    <div
      v-if="!editing"
      class="hidden shrink-0 items-center group-hover:flex"
      @click.stop
    >
      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            class="size-6 text-muted-foreground hover:text-primary"
            aria-label="Rename thread"
            @click="emit('start-rename', row.id)"
          >
            <Icon name="hugeicons:edit-02" class="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Rename thread</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            class="size-6 text-muted-foreground hover:text-destructive"
            aria-label="Delete thread"
            @click="emit('delete', row.id)"
          >
            <Icon name="hugeicons:delete-02" class="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Delete thread</TooltipContent>
      </Tooltip>
    </div>
  </div>
</template>
