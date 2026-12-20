<script setup lang="ts">
import { reactiveOmit } from '@vueuse/core';
import type { HTMLAttributes } from 'vue';
import { computed, onBeforeUnmount, ref } from 'vue';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { hugeicon } from '../hugeicon';
import { useCodeBlockContext } from './context';

const CheckIcon = hugeicon('tick-02');
const CopyIcon = hugeicon('copy-01');

type CodeBlockCopyButtonProps = InstanceType<typeof Button>['$props'];

interface Props extends /* @vue-ignore */ CodeBlockCopyButtonProps {
  timeout?: number;
  class?: HTMLAttributes['class'];
}

const props = withDefaults(defineProps<Props>(), {
  timeout: 2000,
});

const emit = defineEmits<{
  (event: 'copy'): void;
  (event: 'error', error: Error): void;
}>();

const delegatedProps = reactiveOmit(props, 'timeout', 'class');

const { code } = useCodeBlockContext();

const isCopied = ref(false);
let resetTimer: ReturnType<typeof setTimeout> | undefined;

const icon = computed(() => (isCopied.value ? CheckIcon : CopyIcon));

async function copyToClipboard() {
  if (typeof window === 'undefined' || !navigator?.clipboard?.writeText) {
    const error = new Error('Clipboard API not available');
    emit('error', error);
    return;
  }

  try {
    await navigator.clipboard.writeText(code.value);
    isCopied.value = true;
    emit('copy');

    if (resetTimer) {
      clearTimeout(resetTimer);
    }

    resetTimer = setTimeout(() => {
      isCopied.value = false;
    }, props.timeout);
  } catch (error) {
    emit('error', error instanceof Error ? error : new Error('Copy failed'));
  }
}

onBeforeUnmount(() => {
  if (resetTimer) {
    clearTimeout(resetTimer);
  }
});
</script>

<template>
  <Button
    data-slot="code-block-copy-button"
    v-bind="delegatedProps"
    :class="cn('shrink-0', props.class)"
    size="icon"
    variant="ghost"
    @click="copyToClipboard"
  >
    <slot>
      <component :is="icon" :size="14" />
    </slot>
  </Button>
</template>
