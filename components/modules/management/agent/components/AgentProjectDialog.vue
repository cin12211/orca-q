<script setup lang="ts">
import { toast } from 'vue-sonner';
import AgentMemoryEditor from '~/components/modules/agent/components/memory/AgentMemoryEditor.vue';
import { useAgentModelOptions } from '~/components/modules/agent/hooks/useAgentModelOptions';
import { useAgentStore } from '~/core/stores/agentStore';
import { useManagementConnectionStore } from '~/core/stores/managementConnectionStore';
import {
  AI_PROJECT_INSTRUCTIONS_MAX,
  AiReasoningEffort,
  type AiProject,
  type AiProjectSettings,
} from '~/core/types/ai.types';
import { AGENT_PROJECT_ICONS } from '../constants';

const props = defineProps<{
  open: boolean;
  /** Null creates a new project. */
  project: AiProject | null;
  workspaceId: string;
}>();

const emit = defineEmits<{
  'update:open': [open: boolean];
  saved: [project: AiProject];
  delete: [project: AiProject];
}>();

/** "Use the chat's own choice" in the selects. */
const NONE = '__none__';

const EFFORT_OPTIONS: { value: AiReasoningEffort; label: string }[] = [
  { value: AiReasoningEffort.Auto, label: 'Auto' },
  { value: AiReasoningEffort.Off, label: 'Off' },
  { value: AiReasoningEffort.Low, label: 'Low' },
  { value: AiReasoningEffort.Medium, label: 'Medium' },
  { value: AiReasoningEffort.High, label: 'High' },
];

const agentStore = useAgentStore();
const connectionStore = useManagementConnectionStore();
const { options: modelOptions } = useAgentModelOptions();

const draft = reactive({
  name: '',
  icon: AGENT_PROJECT_ICONS[0] as string,
  instructions: '',
  modelKey: NONE,
  effort: NONE as string,
  connectionId: NONE,
});
const isSaving = ref(false);
const saveError = ref<string | null>(null);
const isIconPickerOpen = ref(false);
const tab = ref<'settings' | 'memory'>('settings');

const isEditing = computed(() => Boolean(props.project));

const connections = computed(() =>
  connectionStore.getConnectionsByWorkspaceId(props.workspaceId)
);

const instructionsTooLong = computed(
  () => draft.instructions.length > AI_PROJECT_INSTRUCTIONS_MAX
);

const canSave = computed(
  () => draft.name.trim().length > 0 && !instructionsTooLong.value
);

const modelKeyOf = (settings: AiProjectSettings) => {
  const selection = settings.selection;
  if (!selection) return NONE;
  const option = modelOptions.value.find(
    item =>
      item.kind === selection.kind &&
      item.providerId === selection.providerId &&
      item.modelId === selection.modelId
  );
  return option?.key ?? NONE;
};

const reset = () => {
  const project = props.project;
  draft.name = project?.name ?? '';
  draft.icon = project?.icon ?? AGENT_PROJECT_ICONS[0];
  draft.instructions = project?.instructions ?? '';
  draft.modelKey = project ? modelKeyOf(project.settings) : NONE;
  draft.effort = project?.settings.reasoningEffort ?? NONE;
  draft.connectionId =
    project?.settings.connectionId &&
    connections.value.some(c => c.id === project.settings.connectionId)
      ? project.settings.connectionId
      : NONE;
  saveError.value = null;
  tab.value = 'settings';
};

const buildSettings = (): AiProjectSettings => {
  const settings: AiProjectSettings = {};
  const option = modelOptions.value.find(item => item.key === draft.modelKey);
  if (option) {
    settings.selection = {
      kind: option.kind,
      providerId: option.providerId,
      modelId: option.modelId,
    };
  }
  if (draft.effort !== NONE) {
    settings.reasoningEffort = draft.effort as AiReasoningEffort;
  }
  if (draft.connectionId !== NONE) settings.connectionId = draft.connectionId;
  return settings;
};

const save = async () => {
  if (!canSave.value || isSaving.value) return;
  isSaving.value = true;
  saveError.value = null;
  const input = {
    name: draft.name.trim(),
    icon: draft.icon,
    instructions: draft.instructions,
    settings: buildSettings(),
  };
  try {
    const saved = props.project
      ? await agentStore.updateProject(props.project.id, input)
      : await agentStore.createProject(input);
    toast.success(props.project ? 'Project saved' : 'Project created');
    emit('saved', saved);
    emit('update:open', false);
  } catch (error) {
    const data = (error as { data?: { message?: unknown } })?.data;
    saveError.value =
      typeof data?.message === 'string'
        ? data.message
        : 'Could not save the project.';
  } finally {
    isSaving.value = false;
  }
};

watch(
  () => props.open,
  open => {
    if (open) reset();
  },
  { immediate: true }
);
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle class="text-sm">
          {{ isEditing ? 'Project settings' : 'New project' }}
        </DialogTitle>
        <DialogDescription class="text-xs">
          A project groups chat threads of this workspace. Its instructions are
          added to every chat in it, and new chats start with its defaults.
        </DialogDescription>
      </DialogHeader>

      <Tabs v-if="project" v-model="tab">
        <TabsList class="h-8">
          <TabsTrigger value="settings" class="text-xs">Settings</TabsTrigger>
          <TabsTrigger value="memory" class="text-xs">Memory</TabsTrigger>
        </TabsList>
      </Tabs>

      <div v-if="project && tab === 'memory'" class="flex flex-col gap-2">
        <p class="text-xs text-muted-foreground">
          Notes the agent keeps for the chats of this project. Chats in the
          project also read the workspace memory, but save to this one.
        </p>
        <AgentMemoryEditor scope="project" :owner-id="project.id" />
      </div>

      <form v-else class="flex flex-col gap-4" @submit.prevent="save">
        <div class="flex flex-col gap-1.5">
          <Label class="text-xs" for="agent-project-name">Name and icon</Label>
          <div class="flex items-center gap-2">
            <Popover v-model:open="isIconPickerOpen">
              <PopoverTrigger as-child>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  class="size-8 shrink-0"
                  aria-label="Project icon"
                >
                  <Icon :name="draft.icon" class="size-4!" />
                </Button>
              </PopoverTrigger>
              <PopoverContent class="w-56 p-2" align="start">
                <div class="grid grid-cols-6 gap-1">
                  <Button
                    v-for="icon in AGENT_PROJECT_ICONS"
                    :key="icon"
                    type="button"
                    size="icon"
                    :variant="icon === draft.icon ? 'secondary' : 'ghost'"
                    class="size-8"
                    :aria-label="icon"
                    @click="
                      draft.icon = icon;
                      isIconPickerOpen = false;
                    "
                  >
                    <Icon :name="icon" class="size-4!" />
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <Input
              id="agent-project-name"
              v-model="draft.name"
              class="h-8"
              maxlength="80"
              placeholder="e.g. Monthly sales report"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <Label class="text-xs" for="agent-project-instructions">
            Project instructions
          </Label>
          <p class="text-xs text-muted-foreground">
            Instructions and rules that every chat in this project reads and
            follows.
          </p>
          <Textarea
            id="agent-project-instructions"
            v-model="draft.instructions"
            class="min-h-28 text-sm"
            placeholder="e.g. Use the orders and customers tables. Amounts are in VND. Answer in Vietnamese."
          />
          <p
            class="self-end text-xs tabular-nums"
            :class="
              instructionsTooLong ? 'text-destructive' : 'text-muted-foreground'
            "
          >
            {{ draft.instructions.length.toLocaleString() }} /
            {{ AI_PROJECT_INSTRUCTIONS_MAX.toLocaleString() }}
          </p>
        </div>

        <div class="flex flex-col gap-2">
          <p class="text-xs font-medium">Defaults for new chats</p>

          <div class="flex items-center justify-between gap-4">
            <Label class="text-xs font-normal">Model</Label>
            <Select v-model="draft.modelKey">
              <SelectTrigger
                class="h-8 w-64 text-xs"
                aria-label="Default model"
              >
                <SelectValue placeholder="The chat's current model" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem :value="NONE" class="text-xs">
                  The chat's current model
                </SelectItem>
                <SelectItem
                  v-for="option in modelOptions"
                  :key="option.key"
                  :value="option.key"
                  class="text-xs"
                >
                  {{ option.groupLabel }} · {{ option.rowLabel }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="flex items-center justify-between gap-4">
            <Label class="text-xs font-normal">Thinking effort</Label>
            <Select v-model="draft.effort">
              <SelectTrigger
                class="h-8 w-64 text-xs"
                aria-label="Default thinking effort"
              >
                <SelectValue placeholder="The chat's current effort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem :value="NONE" class="text-xs">
                  The chat's current effort
                </SelectItem>
                <SelectItem
                  v-for="option in EFFORT_OPTIONS"
                  :key="option.value"
                  :value="option.value"
                  class="text-xs"
                >
                  {{ option.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="flex items-center justify-between gap-4">
            <Label class="text-xs font-normal">Connection</Label>
            <Select v-model="draft.connectionId">
              <SelectTrigger
                class="h-8 w-64 text-xs"
                aria-label="Default connection"
              >
                <SelectValue placeholder="The open connection" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem :value="NONE" class="text-xs">
                  The open connection
                </SelectItem>
                <SelectItem
                  v-for="connection in connections"
                  :key="connection.id"
                  :value="connection.id"
                  class="text-xs"
                >
                  {{ connection.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <p v-if="saveError" class="text-xs text-destructive">{{ saveError }}</p>

        <DialogFooter class="items-center gap-2 sm:justify-between">
          <Button
            v-if="project"
            type="button"
            variant="ghost"
            size="sm"
            class="text-destructive hover:text-destructive"
            @click="emit('delete', project)"
          >
            <Icon name="hugeicons:delete-02" class="size-4!" />
            Delete project
          </Button>
          <span v-else />
          <div class="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              @click="emit('update:open', false)"
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" :disabled="!canSave || isSaving">
              {{ isEditing ? 'Save' : 'Create project' }}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
