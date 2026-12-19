<script setup lang="ts">
import { CodeBlock } from '@/components/ai-elements/code-block';

export interface AgentCliApprovalData {
  state: 'pending' | 'approved' | 'declined';
  sql: string;
  connectionName: string;
}

const props = defineProps<{
  approvalId: string;
  data: AgentCliApprovalData;
}>();

const emit = defineEmits<{
  answer: [approvalId: string, approved: boolean];
}>();

const isAnswering = ref(false);

const answer = (approved: boolean) => {
  if (isAnswering.value) return;
  isAnswering.value = true;
  emit('answer', props.approvalId, approved);
};
</script>

<template>
  <div class="rounded-md border bg-card p-3 flex flex-col gap-2">
    <div class="flex items-center gap-1.5 text-sm font-medium">
      <Icon
        name="hugeicons:alert-diamond"
        class="size-4! text-amber-500"
        v-if="data.state === 'pending'"
      />
      <Icon
        name="hugeicons:checkmark-circle-02"
        class="size-4! text-emerald-500"
        v-else-if="data.state === 'approved'"
      />
      <Icon
        name="hugeicons:cancel-circle"
        class="size-4! text-destructive"
        v-else
      />
      <span v-if="data.state === 'pending'">
        Run this statement on {{ data.connectionName }}?
      </span>
      <span v-else-if="data.state === 'approved'">Statement approved</span>
      <span v-else>Statement declined — nothing was changed</span>
    </div>

    <CodeBlock :code="data.sql" language="sql" />

    <div v-if="data.state === 'pending'" class="flex justify-end gap-2">
      <Button
        size="xs"
        variant="outline"
        :disabled="isAnswering"
        @click="answer(false)"
      >
        Decline
      </Button>
      <Button size="xs" :disabled="isAnswering" @click="answer(true)">
        Run statement
      </Button>
    </div>
  </div>
</template>
