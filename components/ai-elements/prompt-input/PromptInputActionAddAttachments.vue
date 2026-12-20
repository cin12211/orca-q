<script setup lang="ts">
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { hugeicon } from '../hugeicon';
import { usePromptInput } from './context';

const ImageIcon = hugeicon('image-01');

type PromptInputActionAddAttachmentsProps = InstanceType<
  typeof DropdownMenuItem
>['$props'];

interface Props extends /* @vue-ignore */ PromptInputActionAddAttachmentsProps {
  label?: string;
}

const props = defineProps<Props>();

const { openFileDialog } = usePromptInput();
</script>

<template>
  <DropdownMenuItem @select.prevent="openFileDialog">
    <ImageIcon class="mr-2 size-4" />
    {{ props.label || 'Add photos or files' }}
  </DropdownMenuItem>
</template>
