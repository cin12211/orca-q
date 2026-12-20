<script setup lang="ts">
import RawQuery from '~/components/modules/raw-query/RawQuery.vue';

//TODO: create lint check error for sql
// https://www.npmjs.com/package/node-sql-parser?activeTab=readme
// https://codemirror.net/examples/lint/

definePageMeta({
  keepalive: true,
  notAllowBottomPanel: true,
  // No row preview here: the right panel only holds the AI chat.
  rightPanelAgentOnly: true,
});
</script>

<template>
  <RawQuery />
</template>
