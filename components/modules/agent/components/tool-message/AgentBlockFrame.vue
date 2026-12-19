<script setup lang="ts">
/** Shared frame of a rich answer block: one header line, then the body. */
const props = defineProps<{
  icon: string;
  title: string;
  meta?: string;
  /** SQL behind the block, offered as a copy button. */
  sql?: string;
  /** Let the body touch the frame, e.g. a grid or a chart. */
  flush?: boolean;
}>();

const copied = ref(false);

const copySql = async () => {
  if (!props.sql) return;
  await navigator.clipboard.writeText(props.sql);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
};
</script>

<template>
  <section class="shrink-0 overflow-hidden rounded-xl border bg-background">
    <header
      class="flex h-9 items-center gap-2 border-b bg-muted/30 pr-1.5 pl-3 text-sm"
    >
      <Icon :name="icon" class="size-3.5! shrink-0 text-muted-foreground" />
      <!-- The title keeps its room; the meta gives way first when narrow. -->
      <span class="min-w-0 shrink truncate" :title="title">{{ title }}</span>
      <span
        v-if="meta"
        class="min-w-0 shrink-[4] truncate text-xs tabular-nums text-muted-foreground"
      >
        {{ meta }}
      </span>
      <div class="ml-auto flex shrink-0 items-center gap-0.5">
        <slot name="actions" />
        <Tooltip v-if="sql">
          <TooltipTrigger as-child>
            <Button
              size="iconSm"
              variant="ghost"
              aria-label="Copy SQL"
              @click="copySql"
            >
              <Icon
                :name="copied ? 'hugeicons:tick-02' : 'hugeicons:copy-01'"
                class="size-3.5!"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Copy SQL</TooltipContent>
        </Tooltip>
      </div>
    </header>
    <div :class="flush ? '' : 'p-3'">
      <slot />
    </div>
  </section>
</template>
