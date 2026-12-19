<script setup lang="ts">
import {
  AGENT_ATTACHMENT_EMPTY,
  AGENT_ATTACHMENT_TABS,
  type AgentAttachmentTab,
} from '../../constants';
import type { AgentAttachment } from '../../types';

const props = defineProps<{
  items: AgentAttachment[];
  /** Narrow side panel: the list replaces the chat, with a way back. */
  compact?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  select: [item: AgentAttachment];
  copy: [item: AgentAttachment];
  openSql: [item: AgentAttachment];
  download: [item: AgentAttachment];
}>();

const tab = ref<AgentAttachmentTab>('all');
const copiedId = ref<string | null>(null);

const countOf = (id: AgentAttachmentTab) =>
  id === 'all'
    ? props.items.length
    : props.items.filter(item => item.kind === id).length;

const visibleItems = computed(() =>
  tab.value === 'all'
    ? props.items
    : props.items.filter(item => item.kind === tab.value)
);

const onCopy = (item: AgentAttachment) => {
  emit('copy', item);
  copiedId.value = item.id;
  setTimeout(() => {
    if (copiedId.value === item.id) copiedId.value = null;
  }, 1500);
};
</script>

<template>
  <aside
    class="flex h-full min-h-0 flex-col"
    :class="compact ? 'bg-background' : 'bg-muted/30'"
  >
    <div
      class="flex shrink-0 items-center gap-2 border-b border-border/60"
      :class="compact ? 'h-9 pr-3 pl-1.5' : 'h-10 justify-between px-4'"
    >
      <!-- In the side panel the list covers the chat: go back instead of close. -->
      <Button
        v-if="compact"
        size="iconSm"
        variant="ghost"
        aria-label="Back to chat"
        @click="emit('close')"
      >
        <Icon name="hugeicons:arrow-left-01" class="size-4!" />
      </Button>
      <div class="flex min-w-0 items-center gap-2">
        <Icon
          v-if="!compact"
          name="hugeicons:attachment-01"
          class="size-4! shrink-0"
        />
        <span class="truncate text-sm font-medium">Attachments</span>
        <span class="text-sm tabular-nums text-muted-foreground">
          {{ items.length }}
        </span>
      </div>
      <Button
        v-if="!compact"
        size="iconSm"
        variant="ghost"
        aria-label="Close attachments"
        @click="emit('close')"
      >
        <Icon name="hugeicons:cancel-01" class="size-4!" />
      </Button>
    </div>

    <Tabs v-model="tab" size="xxs" :class="compact ? 'px-3 py-2' : 'px-4 py-3'">
      <TabsList class="w-full">
        <TabsTrigger
          v-for="option in AGENT_ATTACHMENT_TABS"
          :key="option.id"
          :value="option.id"
        >
          {{ option.label }}
          <span
            v-if="countOf(option.id) && option.id !== 'all'"
            class="tabular-nums text-muted-foreground"
          >
            {{ countOf(option.id) }}
          </span>
        </TabsTrigger>
      </TabsList>
    </Tabs>

    <div
      class="min-h-0 flex-1 overflow-y-auto pb-4"
      :class="compact ? 'px-1.5' : 'px-2'"
    >
      <p
        v-if="!visibleItems.length"
        class="px-2 py-6 text-center text-sm text-muted-foreground"
      >
        {{ AGENT_ATTACHMENT_EMPTY[tab] }}
      </p>
      <ul v-else class="space-y-0.5">
        <li
          v-for="item in visibleItems"
          :key="item.id"
          class="group/item flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-accent/60"
        >
          <span
            class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground"
          >
            <Icon :name="item.icon" class="size-3.5!" />
          </span>
          <component
            :is="item.url ? 'a' : 'button'"
            :type="item.url ? undefined : 'button'"
            :href="item.url"
            :target="item.url ? '_blank' : undefined"
            :rel="item.url ? 'noopener noreferrer' : undefined"
            class="min-w-0 flex-1 text-left"
            @click="item.url ? undefined : emit('select', item)"
          >
            <span
              class="text-sm"
              :class="
                item.kind === 'code'
                  ? 'line-clamp-2 font-mono text-xs leading-5 [overflow-wrap:anywhere]'
                  : 'block truncate'
              "
            >
              {{ item.title }}
            </span>
            <span
              v-if="item.meta"
              class="block truncate text-xs text-muted-foreground"
            >
              {{ item.meta }}
            </span>
          </component>
          <div
            class="flex shrink-0 items-center opacity-0 transition-opacity group-hover/item:opacity-100 focus-within:opacity-100"
          >
            <Tooltip v-if="item.code">
              <TooltipTrigger as-child>
                <Button
                  size="iconSm"
                  variant="ghost"
                  aria-label="Copy"
                  @click="onCopy(item)"
                >
                  <Icon
                    :name="
                      copiedId === item.id
                        ? 'hugeicons:tick-02'
                        : 'hugeicons:copy-01'
                    "
                    class="size-3.5!"
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Copy</TooltipContent>
            </Tooltip>
            <Tooltip v-if="item.code && item.language === 'sql'">
              <TooltipTrigger as-child>
                <Button
                  size="iconSm"
                  variant="ghost"
                  aria-label="Open in SQL editor"
                  @click="emit('openSql', item)"
                >
                  <Icon name="hugeicons:arrow-up-right-01" class="size-3.5!" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open in SQL editor</TooltipContent>
            </Tooltip>
            <Tooltip v-if="item.file">
              <TooltipTrigger as-child>
                <Button
                  size="iconSm"
                  variant="ghost"
                  aria-label="Download"
                  @click="emit('download', item)"
                >
                  <Icon name="hugeicons:download-01" class="size-3.5!" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Download</TooltipContent>
            </Tooltip>
          </div>
        </li>
      </ul>
    </div>
  </aside>
</template>
