<script setup lang="ts">
const props = defineProps<{
  headers: Record<string, string>;
}>();

const emit = defineEmits<{
  'update:headers': [value: Record<string, string>];
}>();

const rows = ref<Array<{ key: string; value: string }>>([]);

watch(
  () => props.headers,
  headers => {
    rows.value = Object.entries(headers).map(([key, value]) => ({
      key,
      value,
    }));
  },
  { immediate: true }
);

const commit = () => {
  emit(
    'update:headers',
    Object.fromEntries(
      rows.value
        .filter(row => row.key.trim())
        .map(row => [row.key.trim(), row.value])
    )
  );
};

const addRow = () => {
  rows.value = [...rows.value, { key: '', value: '' }];
};

const removeRow = (index: number) => {
  rows.value = rows.value.filter((_, i) => i !== index);
  commit();
};
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="flex items-center gap-1.5"
    >
      <Input
        v-model="row.key"
        placeholder="Header"
        class="h-7 flex-1 font-mono text-xs"
        @blur="commit"
      />
      <Input
        v-model="row.value"
        placeholder="Value"
        class="h-7 flex-[2] font-mono text-xs"
        @blur="commit"
      />
      <Button size="iconSm" variant="ghost" @click="removeRow(index)">
        <Icon name="hugeicons:delete-02" class="size-3.5!" />
      </Button>
    </div>
    <Button size="xs" variant="ghost" class="w-fit" @click="addRow">
      <Icon name="hugeicons:add-01" class="size-3.5!" /> Add header
    </Button>
  </div>
</template>
