<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { computed, useSlots } from 'vue';
import 'katex/dist/katex.min.css';
import { Markdown } from 'vue-stream-markdown';
import 'vue-stream-markdown/index.css';
import { cn } from '@/lib/utils';
import { MARKDOWN_ICONS } from './markdownIcons';
import { useMarkdownExtensions } from './useMarkdownExtensions';

interface Props {
  content?: string;
  class?: HTMLAttributes['class'];
}

const props = defineProps<Props>();

const slots = useSlots();
const slotContent = computed<string | undefined>(() => {
  const nodes = slots.default?.();
  if (!Array.isArray(nodes)) {
    return undefined;
  }
  let text = '';
  for (const node of nodes) {
    if (typeof node.children === 'string') text += node.children;
  }
  return text || undefined;
});

const md = computed(() => (slotContent.value ?? props.content ?? '') as string);

const { extensions } = useMarkdownExtensions();
</script>

<template>
  <Markdown
    :content="md"
    :extensions="extensions"
    :icons="MARKDOWN_ICONS"
    :class="
      cn(
        'size-full [&>*:first-child]:mt-0! [&>*:last-child]:mb-0!',
        props.class
      )
    "
    v-bind="$attrs"
  />
</template>
