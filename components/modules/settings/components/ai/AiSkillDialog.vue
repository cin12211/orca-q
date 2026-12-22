<script setup lang="ts">
import { toast } from 'vue-sonner';
import { useAgentStore } from '~/core/stores/agentStore';
import {
  AI_SKILL_DESCRIPTION_MAX,
  AI_SKILL_INSTRUCTIONS_MAX,
  AI_SKILL_NAME_MAX,
  AI_SKILL_NAME_PATTERN,
  type AiSkill,
} from '~/core/types/ai.types';

const props = defineProps<{
  open: boolean;
  /** Null creates a new skill. */
  skill: AiSkill | null;
}>();

const emit = defineEmits<{ 'update:open': [open: boolean] }>();

const agentStore = useAgentStore();

const draft = reactive({ name: '', description: '', instructions: '' });
const isSaving = ref(false);
const saveError = ref<string | null>(null);

/** "Monthly Report" -> "monthly-report", as the name is typed. */
const toSkillName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, AI_SKILL_NAME_MAX);

const finalName = computed(() => draft.name.replace(/-+$/, ''));
const nameValid = computed(() => AI_SKILL_NAME_PATTERN.test(finalName.value));
const descriptionTooLong = computed(
  () => draft.description.length > AI_SKILL_DESCRIPTION_MAX
);
const instructionsTooLong = computed(
  () => draft.instructions.length > AI_SKILL_INSTRUCTIONS_MAX
);
const canSave = computed(
  () =>
    nameValid.value &&
    draft.description.trim().length > 0 &&
    draft.instructions.trim().length > 0 &&
    !descriptionTooLong.value &&
    !instructionsTooLong.value
);

watch(
  () => props.open,
  open => {
    if (!open) return;
    draft.name = props.skill?.name ?? '';
    draft.description = props.skill?.description ?? '';
    draft.instructions = props.skill?.instructions ?? '';
    saveError.value = null;
  },
  { immediate: true }
);

const save = async () => {
  if (!canSave.value || isSaving.value) return;
  isSaving.value = true;
  saveError.value = null;
  const input = {
    name: finalName.value,
    description: draft.description,
    instructions: draft.instructions,
  };
  try {
    if (props.skill) await agentStore.updateSkill(props.skill.id, input);
    else await agentStore.createSkill(input);
    toast.success(props.skill ? 'Skill saved' : 'Skill created');
    emit('update:open', false);
  } catch (error) {
    const data = (error as { data?: { message?: unknown } })?.data;
    saveError.value =
      typeof data?.message === 'string'
        ? data.message
        : 'Could not save the skill.';
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="text-sm">
          {{ skill ? 'Edit skill' : 'New skill' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          A skill is a set of steps the agent follows for one kind of task. It
          loads the skill when a request matches the description, and you can
          attach it yourself by typing / in the chat.
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="save">
        <div class="flex flex-col gap-1.5">
          <Label class="text-xs" for="ai-skill-name">Name</Label>
          <div class="flex items-center gap-1">
            <span class="text-sm text-muted-foreground">/</span>
            <Input
              id="ai-skill-name"
              :model-value="draft.name"
              class="h-8 font-mono text-sm"
              placeholder="monthly-report"
              @update:model-value="draft.name = toSkillName(String($event))"
            />
          </div>
          <p class="text-xs text-muted-foreground">
            Lowercase letters, digits and hyphens. You type it after / in the
            chat.
          </p>
        </div>

        <div class="flex flex-col gap-1.5">
          <Label class="text-xs" for="ai-skill-description">
            When to use it
          </Label>
          <Textarea
            id="ai-skill-description"
            v-model="draft.description"
            class="min-h-16 text-sm"
            placeholder="Use when the user asks for the monthly revenue report."
          />
          <p
            class="self-end text-xs tabular-nums"
            :class="
              descriptionTooLong ? 'text-destructive' : 'text-muted-foreground'
            "
          >
            {{ draft.description.length.toLocaleString() }} /
            {{ AI_SKILL_DESCRIPTION_MAX.toLocaleString() }}
          </p>
        </div>

        <div class="flex flex-col gap-1.5">
          <Label class="text-xs" for="ai-skill-instructions">
            Instructions
          </Label>
          <Textarea
            id="ai-skill-instructions"
            v-model="draft.instructions"
            class="min-h-56 font-mono text-xs"
            placeholder="1. Run the revenue query for the last full month&#10;2. Compare with the month before&#10;3. Answer with a table and three findings"
          />
          <p
            class="self-end text-xs tabular-nums"
            :class="
              instructionsTooLong ? 'text-destructive' : 'text-muted-foreground'
            "
          >
            {{ draft.instructions.length.toLocaleString() }} /
            {{ AI_SKILL_INSTRUCTIONS_MAX.toLocaleString() }}
          </p>
        </div>

        <p v-if="saveError" class="text-xs text-destructive">{{ saveError }}</p>

        <DialogFooter class="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            @click="emit('update:open', false)"
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" :disabled="!canSave || isSaving">
            {{ skill ? 'Save' : 'Create skill' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
