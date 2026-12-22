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
import { Badge } from '@/components/ui/badge';
import { useAgentStore } from '~/core/stores/agentStore';
import type { AiSkill } from '~/core/types/ai.types';
import AiSkillDialog from './AiSkillDialog.vue';

/** Settings > AI > Skills: the steps the agent can load for a task. */
const agentStore = useAgentStore();

const skills = computed(() => agentStore.skills.value);
const isDialogOpen = ref(false);
const editing = ref<AiSkill | null>(null);
const isDeleteOpen = ref(false);
const toDelete = ref<AiSkill | null>(null);
const busyId = ref<string | null>(null);

const errorMessage = (error: unknown, fallback: string) => {
  const data = (error as { data?: { message?: unknown } })?.data;
  return typeof data?.message === 'string' ? data.message : fallback;
};

const openNew = () => {
  editing.value = null;
  isDialogOpen.value = true;
};

const openEdit = (skill: AiSkill) => {
  editing.value = skill;
  isDialogOpen.value = true;
};

const run = async (
  skill: AiSkill,
  action: () => Promise<unknown>,
  ok: string
) => {
  busyId.value = skill.id;
  try {
    await action();
    toast.success(ok);
  } catch (error) {
    toast.error(errorMessage(error, 'Could not change the skill.'));
  } finally {
    busyId.value = null;
  }
};

const setEnabled = (skill: AiSkill, enabled: boolean) =>
  run(
    skill,
    () => agentStore.updateSkill(skill.id, { enabled }),
    enabled ? `/${skill.name} is on` : `/${skill.name} is off`
  );

const reset = (skill: AiSkill) =>
  run(skill, () => agentStore.resetSkill(skill.id), 'Skill reset');

const askDelete = (skill: AiSkill) => {
  toDelete.value = skill;
  isDeleteOpen.value = true;
};

const confirmDelete = () => {
  const skill = toDelete.value;
  isDeleteOpen.value = false;
  if (skill) {
    void run(skill, () => agentStore.deleteSkill(skill.id), 'Skill deleted');
  }
};

onMounted(() => {
  void agentStore.refreshSkills();
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-start justify-between gap-4">
      <p class="text-xs text-muted-foreground">
        Steps the agent follows for one kind of task. It loads a skill when your
        request matches its description; type / in the chat to attach one
        yourself. Skills are shared by every workspace. Local agents (Claude
        Code, Codex) do not use them yet.
      </p>
      <Button size="sm" class="shrink-0" @click="openNew">
        <Icon name="hugeicons:add-01" class="size-4!" />
        New skill
      </Button>
    </div>

    <p v-if="agentStore.skillsError.value" class="text-xs text-destructive">
      {{ agentStore.skillsError.value }}
    </p>

    <div class="flex flex-col divide-y rounded-md border">
      <div
        v-for="skill in skills"
        :key="skill.id"
        class="flex items-start gap-3 px-3 py-2.5"
        :data-skill-name="skill.name"
      >
        <Icon
          name="hugeicons:magic-wand-01"
          class="mt-0.5 size-4! shrink-0 text-muted-foreground"
        />
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <div class="flex items-center gap-1.5">
            <span class="font-mono text-sm font-medium">/{{ skill.name }}</span>
            <Badge
              v-if="skill.builtin"
              variant="secondary"
              class="h-4 px-1.5 text-[10px]"
            >
              OrcaQ
            </Badge>
            <Badge
              v-if="skill.edited"
              variant="outline"
              class="h-4 px-1.5 text-[10px]"
            >
              Edited
            </Badge>
          </div>
          <p
            class="line-clamp-2 text-xs text-muted-foreground"
            :class="!skill.enabled && 'opacity-60'"
          >
            {{ skill.description }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <Button
            v-if="skill.builtin && skill.edited"
            size="sm"
            variant="ghost"
            class="h-7 text-xs"
            :disabled="busyId === skill.id"
            @click="reset(skill)"
          >
            Reset
          </Button>
          <Button
            size="iconSm"
            variant="ghost"
            :aria-label="`Edit /${skill.name}`"
            @click="openEdit(skill)"
          >
            <Icon name="hugeicons:pencil-edit-02" class="size-4!" />
          </Button>
          <Button
            v-if="!skill.builtin"
            size="iconSm"
            variant="ghost"
            class="text-destructive hover:text-destructive"
            :aria-label="`Delete /${skill.name}`"
            @click="askDelete(skill)"
          >
            <Icon name="hugeicons:delete-02" class="size-4!" />
          </Button>
          <Switch
            :model-value="skill.enabled"
            :aria-label="`Use /${skill.name}`"
            :disabled="busyId === skill.id"
            class="ml-1"
            @update:model-value="setEnabled(skill, Boolean($event))"
          />
        </div>
      </div>
      <p
        v-if="!skills.length"
        class="px-3 py-6 text-center text-xs text-muted-foreground"
      >
        No skills yet.
      </p>
    </div>

    <AiSkillDialog v-model:open="isDialogOpen" :skill="editing" />

    <AlertDialog v-model:open="isDeleteOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete /{{ toDelete?.name }}?</AlertDialogTitle>
          <AlertDialogDescription>
            The agent stops using this skill. Chats that used it keep their
            answers.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-white hover:bg-destructive/90"
            @click="confirmDelete"
          >
            Delete skill
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
