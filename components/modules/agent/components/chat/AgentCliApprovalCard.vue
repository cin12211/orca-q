<script setup lang="ts">
import AgentSqlApproval from './AgentSqlApproval.vue';

export interface AgentCliApprovalData {
  state: 'pending' | 'approved' | 'declined';
  sql: string;
  connectionName: string;
  /** A question in place of "Run UPDATE on …?", e.g. for a file delete. */
  title?: string;
  detail?: string;
  confirmLabel?: string;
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
  <AgentSqlApproval
    :state="data.state"
    :sql="data.sql"
    :connection-name="data.connectionName"
    :title="data.title"
    :detail="data.detail"
    :confirm-label="data.confirmLabel"
    :busy="isAnswering"
    @answer="answer"
  />
</template>
