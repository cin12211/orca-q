<script setup lang="ts">
import type { ChatStatus } from 'ai';
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  type PromptInputMessage,
} from '@/components/ai-elements/prompt-input';
import {
  CHAT_TEXT_FILE_ACCEPT,
  CHAT_TEXT_FILE_MAX_BYTES,
  CHAT_TEXT_FILE_MAX_COUNT,
  looksLikeBinaryText,
  type ChatTextAttachment,
} from '~/core/helpers/chat-attachments';
import type {
  AiAgentKind,
  AiReasoningEffort,
  AiSkill,
} from '~/core/types/ai.types';
import type { AgentModelOption } from '../../types';
import AgentModelPicker from './AgentModelPicker.vue';
import AgentPromptAttachments from './AgentPromptAttachments.vue';
import AgentPromptSkills from './AgentPromptSkills.vue';

const props = defineProps<{
  status: ChatStatus;
  disabled?: boolean;
  placeholder?: string;
  options: AgentModelOption[];
  kind: AiAgentKind;
  providerId: string;
  modelId: string;
  effort: AiReasoningEffort;
  effortSupported: boolean;
  /** Effort levels the selected model accepts; absent when unknown. */
  effortLevels?: AiReasoningEffort[];
  /** The open connection, shown under the input. */
  connectionName?: string;
  /** What the agent may do on it, e.g. "Asks before writes". */
  accessLabel?: string;
  compact?: boolean;
  /** Skills that can be attached with "/"; none hides the picker. */
  skills?: AiSkill[];
}>();

const emit = defineEmits<{
  submit: [text: string, files: ChatTextAttachment[], skills: string[]];
  stop: [];
  'select-model': [option: AgentModelOption];
  'manage-models': [];
  'update:effort': [value: AiReasoningEffort];
}>();

const attachmentsRef = ref<InstanceType<typeof AgentPromptAttachments> | null>(
  null
);
const skillsRef = ref<InstanceType<typeof AgentPromptSkills> | null>(null);
const selectedSkills = ref<string[]>([]);
const fileError = ref('');
let fileErrorTimer: ReturnType<typeof setTimeout> | undefined;

const isBusy = computed(
  () => props.status === 'streaming' || props.status === 'submitted'
);

const FILE_ERRORS: Record<string, string> = {
  accept: 'Only text files can be attached (SQL, CSV, JSON, Markdown, logs…).',
  max_file_size: `A file can be up to ${CHAT_TEXT_FILE_MAX_BYTES / 1024} KB.`,
  max_files: `Up to ${CHAT_TEXT_FILE_MAX_COUNT} files per message.`,
};

const showFileError = (message: string) => {
  fileError.value = message;
  clearTimeout(fileErrorTimer);
  fileErrorTimer = setTimeout(() => (fileError.value = ''), 5000);
};

const onFileError = (error: { code: string; message: string }) => {
  showFileError(FILE_ERRORS[error.code] ?? error.message);
};

/** Reads each attached file as UTF-8 text; a binary one is refused. */
const readFiles = async (message: PromptInputMessage) => {
  const read: ChatTextAttachment[] = [];
  for (const file of message.files) {
    const content = await fetch(file.url).then(response => response.text());
    const name = file.filename || 'file.txt';
    if (looksLikeBinaryText(content)) {
      throw new Error(`${name} is not a text file.`);
    }
    read.push({ name, content });
  }
  return read;
};

const onSubmit = async (message: PromptInputMessage) => {
  const text = message.text.trim();
  const skills = selectedSkills.value.filter(name =>
    props.skills?.some(skill => skill.name === name)
  );
  if (!text && !message.files.length && !skills.length) return;
  try {
    emit('submit', text, await readFiles(message), skills);
    selectedSkills.value = [];
  } catch (error) {
    showFileError(error instanceof Error ? error.message : String(error));
    // Keeps the text and the files in the box.
    throw error;
  }
};

/** Files dropped anywhere on the chat. */
const addFiles = (files: File[] | FileList) =>
  attachmentsRef.value?.addFiles(files);

defineExpose({ addFiles });
</script>

<template>
  <PromptInput
    :accept="CHAT_TEXT_FILE_ACCEPT"
    multiple
    :max-files="CHAT_TEXT_FILE_MAX_COUNT"
    :max-file-size="CHAT_TEXT_FILE_MAX_BYTES"
    group-class="rounded-[22px] border-border/70 bg-background shadow-[0_4px_20px_-6px_rgb(0_0_0/0.12)] dark:shadow-none has-[[data-slot=input-group-control]:focus-visible]:ring-0 has-[[data-slot=input-group-control]:focus-visible]:border-border"
    @submit="onSubmit"
    @error="onFileError"
  >
    <AgentPromptSkills
      v-if="skills?.length"
      ref="skillsRef"
      v-model="selectedSkills"
      :skills="skills"
    />
    <AgentPromptAttachments ref="attachmentsRef" />
    <PromptInputBody>
      <PromptInputTextarea
        :placeholder="placeholder ?? 'Ask about your data…'"
        :disabled="disabled"
        :class="
          compact
            ? 'min-h-10 px-3.5 pt-3 text-sm'
            : 'min-h-12 px-4 pt-3.5 text-sm'
        "
      />
    </PromptInputBody>
    <PromptInputFooter :class="compact ? 'px-2 pb-2' : 'px-2.5 pb-2.5'">
      <PromptInputTools class="min-w-0 gap-1.5">
        <Button
          type="button"
          size="iconSm"
          variant="ghost"
          class="size-8 rounded-full text-muted-foreground"
          aria-label="Attach text files"
          title="Attach text files (or drop them on the chat)"
          :disabled="disabled"
          @click="attachmentsRef?.openFileDialog()"
        >
          <Icon name="hugeicons:attachment-01" class="size-4!" />
        </Button>
        <Button
          v-if="skills?.length"
          type="button"
          size="iconSm"
          variant="ghost"
          class="size-8 rounded-full text-muted-foreground"
          aria-label="Attach a skill"
          title="Attach a skill (or type / in the box)"
          :disabled="disabled"
          @click="skillsRef?.openPicker()"
        >
          <Icon name="hugeicons:magic-wand-01" class="size-4!" />
        </Button>
        <span
          v-if="fileError"
          class="truncate text-xs text-destructive"
          role="alert"
        >
          {{ fileError }}
        </span>
        <span
          v-else-if="connectionName && !compact"
          class="flex min-w-0 items-center gap-1 truncate pl-1.5 text-[13px] text-amber-700 dark:text-amber-400"
          :title="
            accessLabel ? `${connectionName}: ${accessLabel}` : connectionName
          "
        >
          <span class="truncate">{{ connectionName }}</span>
          <span v-if="accessLabel" class="shrink-0 text-muted-foreground">
            · {{ accessLabel }}
          </span>
        </span>
      </PromptInputTools>
      <div class="flex shrink-0 items-center gap-1">
        <AgentModelPicker
          :options="options"
          :kind="kind"
          :provider-id="providerId"
          :model-id="modelId"
          :effort="effort"
          :effort-supported="effortSupported"
          :effort-levels="effortLevels"
          :disabled="isBusy"
          @select="emit('select-model', $event)"
          @update:effort="emit('update:effort', $event)"
          @manage="emit('manage-models')"
        />
        <PromptInputSubmit
          :status="status"
          :disabled="disabled && status !== 'streaming'"
          class="size-8 rounded-full"
          @click="
            (event: MouseEvent) => {
              if (isBusy) {
                event.preventDefault();
                emit('stop');
              }
            }
          "
        >
          <Icon
            v-if="status === 'submitted'"
            name="hugeicons:loading-03"
            class="size-4! animate-spin"
          />
          <Icon
            v-else-if="status === 'streaming'"
            name="hugeicons:stop"
            class="size-4!"
          />
          <Icon v-else name="hugeicons:arrow-up-02" class="size-4!" />
        </PromptInputSubmit>
      </div>
    </PromptInputFooter>
  </PromptInput>
</template>
