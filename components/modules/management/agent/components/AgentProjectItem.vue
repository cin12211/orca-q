<script setup lang="ts">
import type { AiProject } from '~/core/types/ai.types';
import { AGENT_THREAD_DRAG_TYPE } from '../constants';

defineProps<{
  project: AiProject;
  expanded: boolean;
  running?: boolean;
  threadCount: number;
}>();

const emit = defineEmits<{
  toggle: [];
  'new-chat': [];
  settings: [];
  contextmenu: [];
  'drop-thread': [threadId: string];
}>();

const isDropTarget = ref(false);

const acceptsDrag = (event: DragEvent) =>
  Boolean(event.dataTransfer?.types.includes(AGENT_THREAD_DRAG_TYPE));

const onDragOver = (event: DragEvent) => {
  if (!acceptsDrag(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  isDropTarget.value = true;
};

const onDrop = (event: DragEvent) => {
  isDropTarget.value = false;
  const threadId = event.dataTransfer?.getData(AGENT_THREAD_DRAG_TYPE);
  if (!threadId) return;
  event.preventDefault();
  emit('drop-thread', threadId);
};
</script>

<template>
  <div
    class="group flex h-7 cursor-pointer items-center gap-1.5 rounded-md pl-2 pr-1 text-sm hover:bg-accent"
    :class="isDropTarget ? 'bg-primary/10 ring-1 ring-primary/40' : ''"
    :data-project-id="project.id"
    @click="emit('toggle')"
    @contextmenu="emit('contextmenu')"
    @dragover="onDragOver"
    @dragleave="isDropTarget = false"
    @drop="onDrop"
  >
    <Icon
      :name="expanded ? 'hugeicons:arrow-down-01' : 'hugeicons:arrow-right-01'"
      class="size-3.5! shrink-0 text-muted-foreground"
    />
    <Icon :name="project.icon" class="size-4! shrink-0 text-muted-foreground" />
    <span class="min-w-0 flex-1 truncate">{{ project.name }}</span>
    <Icon
      v-if="running && !expanded"
      name="hugeicons:loading-03"
      class="size-3.5! shrink-0 animate-spin text-muted-foreground"
      aria-label="A thread is answering"
    />
    <span
      v-if="threadCount"
      class="shrink-0 text-xs text-muted-foreground tabular-nums group-hover:hidden"
    >
      {{ threadCount }}
    </span>
    <div class="hidden shrink-0 items-center group-hover:flex" @click.stop>
      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            class="size-6 text-muted-foreground hover:text-primary"
            aria-label="New chat in project"
            @click="emit('new-chat')"
          >
            <Icon name="hugeicons:quill-write-02" class="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>New chat in this project</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            size="iconSm"
            variant="ghost"
            class="size-6 text-muted-foreground hover:text-primary"
            aria-label="Project settings"
            @click="emit('settings')"
          >
            <Icon name="hugeicons:settings-02" class="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Project settings</TooltipContent>
      </Tooltip>
    </div>
  </div>
</template>
