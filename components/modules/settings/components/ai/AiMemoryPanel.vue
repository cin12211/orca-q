<script setup lang="ts">
import AgentMemoryEditor from '~/components/modules/agent/components/memory/AgentMemoryEditor.vue';
import { DEFAULT_WORKSPACE_ICON } from '~/core/constants/workspace-icon-constants';
import { useAgentStore } from '~/core/stores/agentStore';
import { useWorkspacesStore } from '~/core/stores/useWorkspacesStore';

/** Settings > AI > Memory: what the agent remembers for a workspace. */
const agentStore = useAgentStore();
const workspacesStore = useWorkspacesStore();

const workspaceId = ref('');

const workspaces = computed(() => workspacesStore.workspaces);

watch(
  () => [agentStore.currentWorkspaceId.value, workspaces.value.length],
  () => {
    if (workspaces.value.some(w => w.id === workspaceId.value)) return;
    const current = agentStore.currentWorkspaceId.value;
    workspaceId.value = workspaces.value.some(w => w.id === current)
      ? current
      : (workspaces.value[0]?.id ?? '');
  },
  { immediate: true }
);
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-col gap-1">
      <p class="text-xs text-muted-foreground">
        Notes the agent keeps across the chats of a workspace: how you want
        answers, what tables mean, rules it should follow. It adds to them when
        you say "remember …" or share something worth keeping, and you can edit
        them here. Each project has its own memory in Project settings.
      </p>
    </div>

    <div class="flex items-center justify-between gap-4">
      <Label class="text-xs font-normal">Workspace</Label>
      <Select v-model="workspaceId" :disabled="!workspaces.length">
        <SelectTrigger class="h-8 w-64 text-xs" aria-label="Memory workspace">
          <SelectValue placeholder="No workspace yet" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem
            v-for="workspace in workspaces"
            :key="workspace.id"
            :value="workspace.id"
            class="text-xs"
          >
            <span class="flex items-center gap-1.5">
              <Icon
                :name="workspace.icon || DEFAULT_WORKSPACE_ICON"
                class="size-3.5!"
              />
              {{ workspace.name }}
            </span>
          </SelectItem>
        </SelectContent>
      </Select>
    </div>

    <AgentMemoryEditor
      v-if="workspaceId"
      :key="workspaceId"
      scope="workspace"
      :owner-id="workspaceId"
    />
    <p v-else class="text-xs text-muted-foreground">
      Create a workspace to start a memory.
    </p>
  </div>
</template>
