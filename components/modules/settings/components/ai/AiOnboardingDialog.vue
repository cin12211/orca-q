<script setup lang="ts">
import { useSettingsModal } from '~/core/contexts/useSettingsModal';
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import { useAiLocalTools } from '../../hooks/useAiLocalTools';
import AiLocalToolsPanel from './AiLocalToolsPanel.vue';

const props = defineProps<{
  /** Wait until the welcome tour is over. */
  blocked?: boolean;
}>();

const appConfigStore = useAppConfigStore();
const agentStore = useAgentStore();
const { openSettings } = useSettingsModal();
const { scan, enabledTools, isScanning, scanError, runScan, setToolEnabled } =
  useAiLocalTools();

const shouldShow = computed(
  () =>
    !props.blocked &&
    appConfigStore.hasLoadedPersist &&
    agentStore.isAiAvailable.value &&
    !appConfigStore.aiLocalTools.onboardingSeen
);

const open = ref(false);

watch(
  shouldShow,
  value => {
    if (value) open.value = true;
  },
  { immediate: true }
);

const finish = () => {
  appConfigStore.aiLocalTools.onboardingSeen = true;
  open.value = false;
};

const addProvider = () => {
  finish();
  openSettings('AI');
};

onMounted(() => {
  if (!agentStore.runtime.value) void agentStore.loadRuntime();
});
</script>

<template>
  <Dialog :open="open" @update:open="value => !value && finish()">
    <DialogContent class="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-base">
          <Icon name="hugeicons:ai-chat-02" class="size-5!" />
          Meet the OrcaQ AI chat
        </DialogTitle>
        <DialogDescription class="text-xs">
          Ask questions about your database, get SQL, charts and ERDs. Every
          statement that changes data asks you first. Open it from the AI chat
          button in the title bar or the AI Agent tab.
        </DialogDescription>
      </DialogHeader>

      <AiLocalToolsPanel
        :scan="scan"
        :enabled-tools="enabledTools"
        :is-scanning="isScanning"
        :scan-error="scanError"
        @scan="runScan"
        @toggle="setToolEnabled"
      />

      <div
        class="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
      >
        <div class="flex flex-col gap-0.5">
          <p class="text-sm">Prefer an API key?</p>
          <p class="text-xs text-muted-foreground">
            OpenAI, Claude, xAI, OpenRouter, DeepSeek, Kimi or any compatible
            endpoint.
          </p>
        </div>
        <Button size="sm" variant="outline" @click="addProvider">
          <Icon name="hugeicons:add-01" class="size-4!" /> Add provider
        </Button>
      </div>

      <DialogFooter>
        <Button size="sm" variant="ghost" @click="finish">Skip for now</Button>
        <Button size="sm" @click="finish">Done</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
