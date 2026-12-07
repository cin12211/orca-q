<script setup lang="ts">
import { ref } from 'vue';
import { AiOnboardingDialog } from '~/components/modules/settings/components/ai';
import { useChangelogModal } from '~/core/contexts/useChangelogModal';
import { ManagementConnectionModal } from '../../connection';
import CreateWorkspaceModal from '../components/CreateWorkspaceModal.vue';
import RestoreDataModal from '../components/RestoreDataModal.vue';
import WorkspaceCard from '../components/WorkspaceCard.vue';
import WorkspaceHeader from '../components/WorkspaceHeader.vue';
import { useWorkspaceTour } from '../hooks/useWorkspaceTour';
import { useWorkspaces } from '../hooks/useWorkspaces';

const {
  workspaceStore,
  connectionStore,
  search,
  workspaceId,
  mappedWorkspaces,
  isOpenSelectConnectionModal,
  isOpenCreateWSModal,
  onSelectWorkspace,
} = useWorkspaces();

const { startTour, isTourActive } = useWorkspaceTour({
  isOpenCreateWSModal,
  isOpenSelectConnectionModal,
  workspaceId,
  workspaceStore,
  onSelectWorkspace,
});

const isOpenRestoreDataModal = ref(false);
const { isChangelogOpen } = useChangelogModal();

const config = useRuntimeConfig();
const ggFormLink = config.public.ggFormLink;
</script>

<template>
  <CreateWorkspaceModal
    v-model:open="isOpenCreateWSModal"
    :workspaceSeq="workspaceStore.workspaces.length"
    v-if="isOpenCreateWSModal"
  />

  <RestoreDataModal v-model:open="isOpenRestoreDataModal" />

  <!-- AI onboarding: first visit, never on top of the welcome tour. -->
  <AiOnboardingDialog :blocked="isTourActive || isChangelogOpen" />

  <ManagementConnectionModal
    v-model:open="isOpenSelectConnectionModal"
    :connections="connectionStore.getConnectionsByWorkspaceId(workspaceId)"
    :workspace-id="workspaceId"
  />
  <div
    id="tour-workspace-area"
    class="flex flex-col h-full overflow-y-auto p-4 pt-0 space-y-4 relative"
  >
    <WorkspaceHeader
      @create="isOpenCreateWSModal = true"
      @restore="isOpenRestoreDataModal = true"
      :is-show-button-create="!!mappedWorkspaces.length"
      :is-show-button-restore="!!mappedWorkspaces.length"
    />

    <div class="flex items-center gap-2">
      <div class="relative flex-1">
        <Icon
          name="hugeicons:search-01"
          class="absolute left-2.5 -translate-y-1/2 top-1/2 size-4"
        />
        <Input
          type="text"
          v-model="search"
          placeholder="Search workspaces..."
          class="pl-10 w-full"
        />
      </div>
    </div>

    <div
      class="grid grid-cols-3 gap-4 overflow-y-auto"
      v-if="mappedWorkspaces.length"
    >
      <WorkspaceCard
        v-for="workspace in mappedWorkspaces"
        :workspace="workspace"
        @on-select-workspace="onSelectWorkspace"
      />
    </div>
    <BaseEmpty
      v-else
      title="No workspaces found"
      desc="There is nothing here to show. Let's create your first workspace."
    >
      <div class="flex items-center gap-2">
        <Button
          id="tour-new-workspace-btn-empty"
          variant="default"
          size="sm"
          @click="isOpenCreateWSModal = true"
        >
          <Icon name="hugeicons:plus-sign" />
          New Workspace
        </Button>
        <Button
          variant="outline"
          size="sm"
          @click="isOpenRestoreDataModal = true"
        >
          <Icon name="lucide:upload" />
          Restore Data
        </Button>
        <Button variant="secondary" size="sm" @click="startTour">
          <Icon name="hugeicons:book-open-02" />
          Take a tour
        </Button>
      </div>
    </BaseEmpty>

    <Button class="fixed bottom-0 right-4 z-10" variant="secondary">
      <a :href="ggFormLink" target="_blank">
        <Icon name="hugeicons:chat-feedback-01" /> Give me Feedback
      </a>
    </Button>

    <Button
      class="fixed bottom-16 right-4"
      variant="secondary"
      @click="startTour"
      title="Start Tour"
    >
      <Icon name="hugeicons:book-open-02" /> Take a tour
    </Button>
  </div>
</template>
