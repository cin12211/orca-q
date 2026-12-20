<script setup lang="ts">
import {
  PromptInputHeader,
  usePromptInput,
} from '@/components/ai-elements/prompt-input';

/**
 * The text files waiting to go with the next message, inside the prompt box.
 * Lives under PromptInput to reach its file list.
 */
const { files, removeFile, addFiles, openFileDialog } = usePromptInput();

const sizeOf = (bytes?: number) => {
  if (bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
};

defineExpose({ addFiles, openFileDialog });
</script>

<template>
  <PromptInputHeader v-if="files.length" class="gap-1.5 px-2.5 pt-2.5">
    <span
      v-for="file in files"
      :key="file.id"
      class="flex h-7 max-w-52 items-center gap-1.5 rounded-lg border bg-muted/50 pr-1 pl-2 text-xs"
      :title="file.filename"
    >
      <Icon
        name="hugeicons:file-01"
        class="size-3.5! shrink-0 text-muted-foreground"
      />
      <span class="min-w-0 truncate">{{ file.filename }}</span>
      <span class="shrink-0 text-muted-foreground">
        {{ sizeOf(file.file?.size) }}
      </span>
      <button
        type="button"
        class="flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
        :aria-label="`Remove ${file.filename}`"
        @click="removeFile(file.id)"
      >
        <Icon name="hugeicons:cancel-01" class="size-3!" />
      </button>
    </span>
  </PromptInputHeader>
</template>
