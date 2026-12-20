<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { hugeicon } from '../hugeicon';
import { useMessageBranchContext } from './context';

const ChevronRightIcon = hugeicon('arrow-right-01');

const { goToNext, totalBranches } = useMessageBranchContext();
</script>

<template>
  <Button
    aria-label="Next branch"
    :disabled="totalBranches <= 1"
    size="iconSm"
    type="button"
    variant="ghost"
    v-bind="$attrs"
    @click="goToNext"
  >
    <slot>
      <ChevronRightIcon :size="14" />
    </slot>
  </Button>
</template>
