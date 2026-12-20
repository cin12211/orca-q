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
/** The first page sells the feature; the second sets up a model. */
const step = ref<'intro' | 'setup'>('intro');

const FEATURES = [
  {
    icon: 'hugeicons:ai-chat-02',
    title: 'Ask in plain words',
    text: 'It reads your schema, writes the SQL and runs it for you.',
  },
  {
    icon: 'hugeicons:chart-line-data-02',
    title: 'Charts and ERDs',
    text: 'Turn any result into a chart, a diagram or a file to download.',
  },
  {
    icon: 'hugeicons:file-edit',
    title: 'Works in your query files',
    text: 'Creates, edits and runs your Raw Query files from the side panel.',
  },
  {
    icon: 'hugeicons:security-check',
    title: 'You stay in control',
    text: 'Anything that changes data or deletes a file waits for your OK.',
  },
] as const;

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
  step.value = 'intro';
};

const startSetup = () => {
  step.value = 'setup';
  // Most people already have a CLI signed in: look for it straight away.
  if (!scan.value && !isScanning.value) runScan();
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
    <DialogContent
      class="max-h-[88vh] gap-0 overflow-y-auto p-0 sm:max-w-2xl"
      @open-auto-focus.prevent
    >
      <template v-if="step === 'intro'">
        <div
          class="relative overflow-hidden border-b bg-linear-to-br from-violet-500/15 via-fuchsia-500/10 to-sky-500/15 px-8 pt-8 pb-6"
        >
          <div
            class="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-violet-500/20 blur-3xl"
          />
          <div
            class="pointer-events-none absolute -bottom-28 -left-10 size-64 rounded-full bg-sky-500/20 blur-3xl"
          />

          <div class="relative flex flex-col gap-3">
            <span
              class="flex w-fit items-center gap-1.5 rounded-full border border-violet-500/30 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300"
            >
              <Icon name="hugeicons:sparkles" class="size-3.5!" />
              New in OrcaQ
            </span>
            <DialogTitle class="text-2xl leading-tight font-semibold">
              Talk to your database.
            </DialogTitle>
            <DialogDescription class="max-w-md text-sm text-muted-foreground">
              Ask a question, get the answer with the SQL, the result and a
              chart. It works with every connection, and with the AI you already
              use.
            </DialogDescription>
          </div>

          <!-- A small preview of a chat, so the idea is clear at a glance. -->
          <div
            aria-hidden="true"
            class="relative mt-6 flex flex-col gap-2.5 rounded-xl border bg-background/90 p-4 shadow-sm"
          >
            <div
              class="ml-auto w-fit max-w-[80%] rounded-2xl bg-muted px-3.5 py-2 text-xs"
            >
              Which 5 customers spent the most this month?
            </div>
            <div
              class="flex items-center gap-1.5 text-[11px] text-muted-foreground"
            >
              <Icon name="hugeicons:database-01" class="size-3.5!" />
              Read 3 tables · Ran 1 query
            </div>
            <div class="flex items-end gap-1.5 px-1" style="height: 56px">
              <div
                v-for="(height, index) in [92, 74, 61, 48, 35]"
                :key="index"
                class="flex-1 rounded-t-[4px] bg-violet-500/80"
                :style="{ height: `${height}%`, opacity: 1 - index * 0.13 }"
              />
            </div>
            <p class="text-xs">
              <span class="font-medium">Acme Corp</span> leads with $48.2k, 24%
              more than last month.
            </p>
          </div>
        </div>

        <div class="grid gap-3 px-8 py-6 sm:grid-cols-2">
          <div
            v-for="feature in FEATURES"
            :key="feature.title"
            class="flex gap-3"
          >
            <span
              class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300"
            >
              <Icon :name="feature.icon" class="size-4!" />
            </span>
            <div class="flex flex-col gap-0.5">
              <p class="text-sm font-medium">{{ feature.title }}</p>
              <p class="text-xs leading-relaxed text-muted-foreground">
                {{ feature.text }}
              </p>
            </div>
          </div>
        </div>

        <div
          class="flex flex-col-reverse gap-2 border-t px-8 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p class="text-xs text-muted-foreground">
            Uses Claude Code, Codex, Gemini CLI or OpenCode, or your own API
            key.
          </p>
          <div class="flex gap-2">
            <Button size="sm" variant="ghost" @click="finish">
              Maybe later
            </Button>
            <Button size="sm" @click="startSetup">
              Set up AI
              <Icon name="hugeicons:arrow-right-02" class="size-4!" />
            </Button>
          </div>
        </div>
      </template>

      <div v-else class="flex flex-col gap-4 p-6">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2 text-base">
            <Icon name="hugeicons:ai-magic" class="size-5!" />
            Connect a model
          </DialogTitle>
          <DialogDescription class="text-xs">
            Turn on an AI tool you already have, or add an API key. You can
            change this later in Settings > AI. Open the chat from the AI button
            in the title bar or the AI Agent tab.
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

        <DialogFooter class="sm:justify-between">
          <Button size="sm" variant="ghost" @click="step = 'intro'">
            <Icon name="hugeicons:arrow-left-01" class="size-4!" /> Back
          </Button>
          <div class="flex gap-2">
            <Button size="sm" variant="ghost" @click="finish">
              Skip for now
            </Button>
            <Button size="sm" @click="finish">Done</Button>
          </div>
        </DialogFooter>
      </div>
    </DialogContent>
  </Dialog>
</template>
