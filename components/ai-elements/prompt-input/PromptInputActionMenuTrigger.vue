<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { hugeicon } from '../hugeicon';
import PromptInputButton from './PromptInputButton.vue';

const PlusIcon = hugeicon('plus-sign');

type DropdownMenuTriggerProps = InstanceType<
  typeof DropdownMenuTrigger
>['$props'];

interface Props extends /* @vue-ignore */ DropdownMenuTriggerProps {
  class?: HTMLAttributes['class'];
}

const props = defineProps<Props>();
</script>

<template>
  <DropdownMenuTrigger as-child>
    <PromptInputButton :class="props.class" v-bind="props">
      <slot><PlusIcon class="size-4" /></slot>
    </PromptInputButton>
  </DropdownMenuTrigger>
</template>
