<script setup lang="ts">
import { computed, inject, type Ref } from 'vue';
import { formatBytes } from '~/core/helpers';
import { useFileDownload } from '../../hooks/useFileDownload';
import type { AgentExportFileResult } from '../../types';

const props = defineProps<{
  data: AgentExportFileResult;
}>();

const activeExportPreview = inject<Ref<AgentExportFileResult | null>>(
  'activeExportPreview'
);

const { downloadFile } = useFileDownload();

const handleOpenPreview = () => {
  if (activeExportPreview) {
    activeExportPreview.value = props.data;
  }
};

//TODO: fix convert to use hugeicons
const formatIcon = computed(() => {
  switch (props.data.format) {
    case 'json':
      return 'lucide:braces';
    case 'sql':
      return 'lucide:database';
    case 'markdown':
      return 'lucide:file-text';
    case 'xml':
      return 'lucide:code-xml';
    case 'yaml':
      return 'lucide:settings-2';
    case 'html':
      return 'lucide:globe';
    case 'tsv':
    case 'csv':
      return 'lucide:table-2';
    case 'txt':
      return 'lucide:file';
    default:
      return 'lucide:file-text';
  }
});

const fileSizeLabel = computed(() => {
  const size = props.data.fileSize;
  return formatBytes(size);
});

const description = computed(() => {
  if (props.data.error) return props.data.error;
  const parts = [props.data.format.toUpperCase(), fileSizeLabel.value];
  if (props.data.preview?.truncated) {
    parts.push(`first ${props.data.preview.rows.length} rows shown`);
  }
  return parts.join(' · ');
});

const handleDownload = async () => {
  await downloadFile(props.data);
};
</script>

<template>
  <div
    class="flex items-center gap-3 rounded-xl border bg-background px-3 py-2.5"
  >
    <span
      class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
    >
      <Icon :name="formatIcon" class="size-4!" />
    </span>
    <div class="min-w-0 flex-1">
      <p class="truncate text-sm">{{ data.filename }}</p>
      <p
        class="truncate text-xs text-muted-foreground"
        :class="data.error ? 'text-destructive' : ''"
      >
        {{ description }}
      </p>
    </div>
    <Button
      size="sm"
      variant="ghost"
      class="h-8 rounded-full font-normal"
      :disabled="!!data.error"
      @click="handleOpenPreview"
    >
      <Icon name="hugeicons:view" class="size-4!" />
      Preview
    </Button>
    <Button
      size="sm"
      variant="outline"
      class="h-8 rounded-full font-normal"
      :disabled="!!data.error"
      @click="handleDownload"
    >
      <Icon name="hugeicons:download-04" class="size-4!" />
      Download
    </Button>
  </div>
</template>
