<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { hugeicon } from '../hugeicon';
import { useMessageBranchContext } from './context';

const ChevronLeftIcon = hugeicon('arrow-left-01');

const { goToPrevious, totalBranches } = useMessageBranchContext();
</script>

<template>
  <Button
    aria-label="Previous branch"
    :disabled="totalBranches <= 1"
    size="iconSm"
    type="button"
    variant="ghost"
    v-bind="$attrs"
    @click="goToPrevious"
  >
    <slot>
      <ChevronLeftIcon :size="14" />
    </slot>
  </Button>
</template>
