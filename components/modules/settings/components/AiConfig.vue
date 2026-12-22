<script setup lang="ts">
import { useAgentStore } from '~/core/stores/agentStore';
import { useAppConfigStore } from '~/core/stores/appConfigStore';
import { AI_SETTINGS_TABS, DEFAULT_AI_SETTINGS_TAB } from '../constants';
import { useAiLocalTools } from '../hooks/useAiLocalTools';
import type { AiSettingsTab } from '../types';
import AgentConfig from './AgentConfig.vue';
import {
  AiLocalToolsPanel,
  AiLogsPanel,
  AiMemoryPanel,
  AiSkillsPanel,
  AiProvidersPanel,
} from './ai';

const AI_NAV_NAME = 'AI';

const agentStore = useAgentStore();
const appConfigStore = useAppConfigStore();
const { scan, enabledTools, isScanning, scanError, runScan, setToolEnabled } =
  useAiLocalTools();

const tab = computed<AiSettingsTab>({
  get: () => {
    const saved = appConfigStore.settingsNavigation.subTabs[AI_NAV_NAME];
    return AI_SETTINGS_TABS.includes(saved as AiSettingsTab)
      ? (saved as AiSettingsTab)
      : DEFAULT_AI_SETTINGS_TAB;
  },
  set: value => {
    appConfigStore.setSettingsSubTab(AI_NAV_NAME, value);
  },
});

onMounted(() => {
  if (!agentStore.runtime.value) void agentStore.loadRuntime();
});

// The user already agreed to scanning: refresh the list when the tab opens
// instead of asking them to scan again after every restart.
watch(
  tab,
  next => {
    if (
      next === 'local' &&
      !scan.value &&
      appConfigStore.aiLocalTools.scanConsent
    ) {
      void runScan();
    }
  },
  { immediate: true }
);
</script>

<template>
  <div class="flex h-full flex-col gap-4 overflow-y-auto">
    <div>
      <h4
        class="mb-2 flex items-center gap-1 text-sm font-medium leading-7 text-primary"
      >
        <Icon name="hugeicons:ai-brain-01" class="size-5!" /> AI
      </h4>
      <p class="text-xs text-muted-foreground">
        Choose which AI answers in the chat: a provider with your own API key,
        or an AI tool already installed on this machine.
      </p>
    </div>

    <div
      v-if="agentStore.runtime.value && !agentStore.isAiAvailable.value"
      class="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs"
    >
      <Icon
        name="hugeicons:information-circle"
        class="mt-0.5 size-4! text-amber-600"
      />
      <span>
        AI is turned off in the web version: chat memory and local agents run on
        your own machine. Open OrcaQ in the desktop app, or run it locally with
        npx, to use AI.
      </span>
    </div>

    <Tabs v-model="tab" class="min-h-0 flex-1">
      <TabsList class="h-8">
        <TabsTrigger value="providers" class="text-xs">Providers</TabsTrigger>
        <TabsTrigger value="local" class="text-xs">Local agents</TabsTrigger>
        <TabsTrigger value="chat" class="text-xs">Chat</TabsTrigger>
        <TabsTrigger value="skills" class="text-xs">Skills</TabsTrigger>
        <TabsTrigger value="memory" class="text-xs">Memory</TabsTrigger>
        <TabsTrigger value="logs" class="text-xs">Logs</TabsTrigger>
      </TabsList>
      <TabsContent value="providers" class="mt-3">
        <AiProvidersPanel />
      </TabsContent>
      <TabsContent value="local" class="mt-3">
        <AiLocalToolsPanel
          :scan="scan"
          :enabled-tools="enabledTools"
          :is-scanning="isScanning"
          :scan-error="scanError"
          @scan="runScan"
          @toggle="setToolEnabled"
        />
      </TabsContent>
      <TabsContent value="chat" class="mt-3">
        <AgentConfig />
      </TabsContent>
      <TabsContent value="skills" class="mt-3">
        <AiSkillsPanel v-if="tab === 'skills'" />
      </TabsContent>
      <TabsContent value="memory" class="mt-3">
        <AiMemoryPanel v-if="tab === 'memory'" />
      </TabsContent>
      <TabsContent value="logs" class="mt-3">
        <AiLogsPanel v-if="tab === 'logs'" />
      </TabsContent>
    </Tabs>
  </div>
</template>
