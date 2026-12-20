<script setup lang="ts">
/** A text file sent with a message: a chip that opens to show its text. */
const props = defineProps<{
  name: string;
  content: string;
}>();

const open = ref(false);

const lineCount = computed(() => props.content.split('\n').length);
</script>

<template>
  <div class="flex max-w-full min-w-0 flex-col gap-1">
    <button
      type="button"
      class="flex h-7 w-fit max-w-full shrink-0 items-center gap-1.5 rounded-lg border bg-background/60 px-2 text-xs"
      :aria-expanded="open"
      :title="`${name} · ${lineCount} ${lineCount === 1 ? 'line' : 'lines'}`"
      @click="open = !open"
    >
      <Icon
        name="hugeicons:file-01"
        class="size-3.5! shrink-0 text-muted-foreground"
      />
      <span class="min-w-0 truncate font-medium">{{ name }}</span>
      <Icon
        name="hugeicons:arrow-down-01"
        class="size-3! shrink-0 text-muted-foreground transition-transform"
        :class="open ? 'rotate-180' : ''"
      />
    </button>
    <pre
      v-if="open"
      class="max-h-64 overflow-auto rounded-lg border bg-background/60 p-2.5 font-mono text-xs whitespace-pre"
      >{{ content }}</pre
    >
  </div>
</template>
