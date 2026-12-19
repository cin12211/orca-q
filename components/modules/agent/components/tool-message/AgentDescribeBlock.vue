<script setup lang="ts">
import type { AgentDescribeTableResult } from '../../types';
import AgentBlockFrame from './AgentBlockFrame.vue';

const props = defineProps<{
  data: AgentDescribeTableResult;
}>();

const meta = computed(() => {
  const count = props.data.columns.length;
  return `${count} ${count === 1 ? 'column' : 'columns'}`;
});
</script>

<template>
  <AgentBlockFrame
    icon="hugeicons:table-02"
    :title="data.tableName"
    :meta="meta"
    flush
  >
    <p v-if="data.summary" class="border-b px-3 py-2.5 text-sm leading-6">
      {{ data.summary }}
    </p>
    <div class="max-h-96 overflow-auto">
      <table class="w-full text-sm">
        <thead class="sticky top-0 bg-background text-xs text-muted-foreground">
          <tr class="border-b">
            <th class="px-3 py-1.5 text-left font-normal">Column</th>
            <th class="px-3 py-1.5 text-left font-normal">Type</th>
            <th class="px-3 py-1.5 text-left font-normal">Notes</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="column in data.columns"
            :key="column.name"
            class="border-b last:border-b-0"
          >
            <td class="px-3 py-1.5 align-top">
              <span class="flex items-center gap-1.5 font-mono text-xs">
                <Icon
                  v-if="column.isPrimaryKey"
                  name="hugeicons:key-01"
                  class="size-3.5! text-amber-500"
                  aria-label="Primary key"
                />
                <Icon
                  v-else-if="column.isForeignKey"
                  name="hugeicons:link-04"
                  class="size-3.5! text-sky-500"
                  aria-label="Foreign key"
                />
                <span v-else class="size-3.5" />
                {{ column.name }}
              </span>
            </td>
            <td class="px-3 py-1.5 align-top">
              <span class="font-mono text-xs text-muted-foreground">
                {{ column.type }}
              </span>
              <span
                v-if="!column.isNullable"
                class="ml-1.5 text-xs text-muted-foreground/80"
              >
                not null
              </span>
            </td>
            <td class="px-3 py-1.5 align-top text-xs text-muted-foreground">
              <template v-if="column.referencesTable">
                → {{ column.referencesTable }}
              </template>
              <template v-if="column.referencesTable && column.description">
                ·
              </template>
              {{ column.description }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div
      v-if="data.relatedTables.length"
      class="flex flex-wrap items-center gap-1.5 border-t px-3 py-2 text-xs text-muted-foreground"
    >
      Related
      <span
        v-for="table in data.relatedTables"
        :key="table"
        class="rounded-md bg-muted px-1.5 py-0.5 font-mono text-foreground"
      >
        {{ table }}
      </span>
    </div>
  </AgentBlockFrame>
</template>
