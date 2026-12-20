<script setup lang="ts">
// import type { InputGroupButtonVariants } from '@/components/ui/input-group'
import type { HTMLAttributes } from 'vue';
import { computed } from 'vue';
import type { ChatStatus } from 'ai';
import { InputGroupButton } from '@/components/ui/input-group';
import { cn } from '@/lib/utils';
import { hugeicon } from '../hugeicon';

const CornerDownLeftIcon = hugeicon('arrow-turn-backward');
const Loader2Icon = hugeicon('loading-03');
const SquareIcon = hugeicon('stop');
const XIcon = hugeicon('cancel-01');

type InputGroupButtonProps = InstanceType<typeof InputGroupButton>['$props'];

interface Props extends /* @vue-ignore */ InputGroupButtonProps {
  class?: HTMLAttributes['class'];
  status?: ChatStatus;
  variant?: InputGroupButtonProps['variant'];
  size?: InputGroupButtonProps['size'];
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'icon-sm',
});

const icon = computed(() => {
  if (props.status === 'submitted') {
    return Loader2Icon;
  } else if (props.status === 'streaming') {
    return SquareIcon;
  } else if (props.status === 'error') {
    return XIcon;
  }
  return CornerDownLeftIcon;
});

const iconClass = computed(() => {
  if (props.status === 'submitted') {
    return 'size-4 animate-spin';
  }
  return 'size-4';
});

const { status, size, variant, class: _, ...restProps } = props;
</script>

<template>
  <InputGroupButton
    aria-label="Submit"
    :class="cn(props.class)"
    :size="size"
    :variant="variant"
    type="submit"
    v-bind="restProps"
  >
    <slot>
      <component :is="icon" :class="iconClass" />
    </slot>
  </InputGroupButton>
</template>
