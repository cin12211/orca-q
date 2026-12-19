<script setup lang="ts">
import { Shimmer } from '@/components/ai-elements/shimmer';
import { ScrambleText } from '@/components/base/scramble-text';
import { AGENT_THINKING_STYLE_KEY } from '../../constants';

/** A label that animates while work runs, in the style from Settings. */
const props = withDefaults(
  defineProps<{
    text: string;
    /** Shimmer sweep, in seconds. */
    duration?: number;
  }>(),
  { duration: 2 }
);

const style = inject(AGENT_THINKING_STYLE_KEY, ref('shimmer'));
</script>

<template>
  <!-- Keyed by text: the scramble starts again when the label changes. -->
  <ScrambleText
    v-if="style === 'scramble'"
    :key="props.text"
    class="whitespace-pre"
    :texts="[props.text]"
    :loop-delay="1200"
  />
  <Shimmer v-else as="span" :duration="props.duration">{{
    props.text
  }}</Shimmer>
</template>
