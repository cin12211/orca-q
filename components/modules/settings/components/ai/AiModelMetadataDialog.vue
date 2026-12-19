<script setup lang="ts">
import {
  AiModelMetadataField,
  type AiModelConfig,
  type AiModelMetadata,
} from '~/core/types/ai.types';

const props = defineProps<{
  model: AiModelConfig | null;
}>();

const emit = defineEmits<{
  close: [];
  save: [patch: Partial<AiModelMetadata> & { label?: string }];
}>();

const draft = reactive({
  label: '',
  contextWindow: '',
  maxOutputTokens: '',
  supportsImage: false,
  supportsPdf: false,
  supportsToolCall: true,
  supportsReasoning: false,
});

watch(
  () => props.model,
  model => {
    if (!model) return;
    draft.label = model.label ?? '';
    draft.contextWindow = model.contextWindow
      ? String(model.contextWindow)
      : '';
    draft.maxOutputTokens = model.maxOutputTokens
      ? String(model.maxOutputTokens)
      : '';
    draft.supportsImage = Boolean(model.supportsImage);
    draft.supportsPdf = Boolean(model.supportsPdf);
    draft.supportsToolCall = model.supportsToolCall !== false;
    draft.supportsReasoning = Boolean(model.supportsReasoning);
  },
  { immediate: true }
);

const toInt = (value: string) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

const save = () => {
  if (!props.model) return;
  const patch: Partial<AiModelMetadata> & { label?: string } = {
    label: draft.label.trim() || undefined,
  };
  const before = props.model;
  const next: AiModelMetadata = {
    contextWindow: toInt(draft.contextWindow),
    maxOutputTokens: toInt(draft.maxOutputTokens),
    supportsImage: draft.supportsImage,
    supportsPdf: draft.supportsPdf,
    supportsToolCall: draft.supportsToolCall,
    supportsReasoning: draft.supportsReasoning,
  };
  // Only fields the user changed become user edits (the catalog keeps filling the rest).
  for (const field of Object.values(AiModelMetadataField)) {
    if (next[field] !== before[field]) {
      (patch as Record<string, unknown>)[field] = next[field];
    }
  }
  emit('save', patch);
};

const FLAGS = [
  {
    key: 'supportsToolCall',
    label: 'Tool calls',
    hint: 'Needed for database tools',
  },
  {
    key: 'supportsReasoning',
    label: 'Reasoning',
    hint: 'Shows a thinking trace',
  },
  { key: 'supportsImage', label: 'Images', hint: 'Accepts image input' },
  { key: 'supportsPdf', label: 'PDF', hint: 'Accepts PDF input' },
] as const;
</script>

<template>
  <Dialog :open="!!model" @update:open="open => !open && emit('close')">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="text-sm">Model settings</DialogTitle>
        <DialogDescription class="text-xs font-mono">
          {{ model?.id }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <p class="text-xs">Display name</p>
          <Input
            v-model="draft.label"
            :placeholder="model?.id"
            class="h-8 text-xs"
          />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="flex flex-col gap-1">
            <p class="text-xs">Context window</p>
            <Input
              v-model="draft.contextWindow"
              inputmode="numeric"
              placeholder="128000"
              class="h-8 font-mono text-xs"
            />
          </div>
          <div class="flex flex-col gap-1">
            <p class="text-xs">Max output tokens</p>
            <Input
              v-model="draft.maxOutputTokens"
              inputmode="numeric"
              placeholder="Provider default"
              class="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <div
            v-for="flag in FLAGS"
            :key="flag.key"
            class="flex items-center justify-between gap-4"
          >
            <div class="flex flex-col gap-0.5">
              <p class="text-xs">{{ flag.label }}</p>
              <p class="text-xs text-muted-foreground">{{ flag.hint }}</p>
            </div>
            <Switch v-model="draft[flag.key]" class="cursor-pointer" />
          </div>
        </div>
        <p class="text-xs text-muted-foreground">
          Empty fields are filled from OrcaQ's model catalog. Your edits always
          win.
        </p>
      </div>

      <DialogFooter>
        <Button size="sm" variant="outline" @click="emit('close')"
          >Cancel</Button
        >
        <Button size="sm" @click="save">Save</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
