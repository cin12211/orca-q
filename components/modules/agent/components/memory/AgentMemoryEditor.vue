<script setup lang="ts">
import { toast } from 'vue-sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  AI_MEMORY_MAX,
  type AiMemory,
  type AiMemoryScope,
} from '~/core/types/ai.types';
import { agentAiService } from '../../services/agent-ai.service';

/**
 * Edits the memory the agent keeps for a workspace or a project. The agent
 * writes the same text when it remembers something in a chat.
 */
const props = defineProps<{
  scope: AiMemoryScope;
  /** Workspace id, or project id. */
  ownerId: string;
}>();

const PLACEHOLDER: Record<AiMemoryScope, string> = {
  workspace:
    '- Answer in Vietnamese\n- Amounts are in VND\n- "Active customer" means an order in the last 90 days',
  project:
    '- The report covers orders with status paid\n- Group revenue by month, newest first',
};

const memory = ref<AiMemory | null>(null);
const draft = ref('');
const isLoading = ref(false);
const isSaving = ref(false);
const loadError = ref<string | null>(null);
const isClearDialogOpen = ref(false);

const saved = computed(() => memory.value?.content ?? '');
const isDirty = computed(() => draft.value.trim() !== saved.value.trim());
const isTooLong = computed(() => draft.value.trim().length > AI_MEMORY_MAX);

const updatedLabel = computed(() => {
  const at = memory.value?.updatedAt;
  return at ? new Date(at).toLocaleString() : null;
});

const errorMessage = (error: unknown, fallback: string) => {
  const data = (error as { data?: { message?: unknown } })?.data;
  return typeof data?.message === 'string' ? data.message : fallback;
};

const load = async () => {
  if (!props.ownerId) return;
  isLoading.value = true;
  loadError.value = null;
  try {
    memory.value =
      props.scope === 'project'
        ? await agentAiService.getProjectMemory(props.ownerId)
        : await agentAiService.getWorkspaceMemory(props.ownerId);
    draft.value = memory.value.content;
  } catch (error) {
    loadError.value = errorMessage(error, 'Could not load the memory.');
  } finally {
    isLoading.value = false;
  }
};

const write = async (content: string, message: string) => {
  isSaving.value = true;
  try {
    memory.value =
      props.scope === 'project'
        ? await agentAiService.saveProjectMemory(props.ownerId, content)
        : await agentAiService.saveWorkspaceMemory(props.ownerId, content);
    draft.value = memory.value.content;
    toast.success(message);
  } catch (error) {
    toast.error(errorMessage(error, 'Could not save the memory.'));
  } finally {
    isSaving.value = false;
  }
};

const save = () => {
  if (!isDirty.value || isTooLong.value || isSaving.value) return;
  void write(draft.value, 'Memory saved');
};

const confirmClear = () => {
  isClearDialogOpen.value = false;
  void write('', 'Memory cleared');
};

watch(() => [props.scope, props.ownerId], load, { immediate: true });

defineExpose({ reload: load });
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="agent-memory-editor">
    <div
      v-if="loadError"
      class="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
    >
      <span>{{ loadError }}</span>
      <Button size="sm" variant="outline" class="h-7" @click="load">
        Try again
      </Button>
    </div>

    <Textarea
      v-model="draft"
      :aria-label="scope === 'project' ? 'Project memory' : 'Workspace memory'"
      class="min-h-56 text-sm"
      :placeholder="PLACEHOLDER[scope]"
      :disabled="isLoading"
      @keydown.meta.s.prevent="save"
      @keydown.ctrl.s.prevent="save"
    />

    <div class="flex items-center justify-between gap-2 text-xs">
      <span class="text-muted-foreground">
        <template v-if="isLoading">Loading…</template>
        <template v-else-if="updatedLabel">
          Last updated {{ updatedLabel }}
        </template>
        <template v-else>Nothing remembered yet</template>
      </span>
      <span
        class="tabular-nums"
        :class="isTooLong ? 'text-destructive' : 'text-muted-foreground'"
      >
        {{ draft.trim().length.toLocaleString() }} /
        {{ AI_MEMORY_MAX.toLocaleString() }}
      </span>
    </div>

    <div class="flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="text-destructive hover:text-destructive"
        :disabled="!saved || isSaving"
        @click="isClearDialogOpen = true"
      >
        <Icon name="hugeicons:delete-02" class="size-4!" />
        Clear memory
      </Button>
      <div class="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="!isDirty || isSaving"
          @click="draft = saved"
        >
          Revert
        </Button>
        <Button
          type="button"
          size="sm"
          :disabled="!isDirty || isTooLong || isSaving"
          @click="save"
        >
          Save memory
        </Button>
      </div>
    </div>

    <AlertDialog v-model:open="isClearDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Clear this memory?</AlertDialogTitle>
          <AlertDialogDescription>
            The agent forgets everything saved here. Chats and their history
            stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-white hover:bg-destructive/90"
            @click="confirmClear"
          >
            Clear memory
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
