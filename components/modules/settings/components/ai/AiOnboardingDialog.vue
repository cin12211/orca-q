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

/** The steps of the preview answer, as the chat lists them. */
const PREVIEW_STEPS = [
  {
    icon: 'hugeicons:ai-brain-01',
    title: 'Thought',
    detail: 'Revenue is the sum of orders.total per month',
    mono: false,
  },
  {
    icon: 'hugeicons:table',
    title: 'Described',
    detail: 'public.orders',
    mono: true,
  },
  {
    icon: 'hugeicons:source-code',
    title: 'Ran query',
    detail: "SELECT date_trunc('month', created_at) …",
    mono: true,
  },
  {
    icon: 'hugeicons:chart-line-data-02',
    title: 'Drew a chart',
    detail: 'Line · 12 months',
    mono: false,
  },
];

const PREVIEW_MONTHS = ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Dec'];

/** Monthly revenue for the preview chart, drawn as a line over an area. */
const PREVIEW_CHART = (() => {
  const values = [52, 58, 55, 66, 71, 69, 80, 86, 83, 95, 104, 118];
  const max = Math.max(...values);
  const min = Math.min(...values) - 8;
  const points = values.map((value, index) => ({
    x: 4 + (index / (values.length - 1)) * 312,
    y: 44 - ((value - min) / (max - min)) * 38,
  }));
  const line = points
    .map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`)
    .join(' ');
  return {
    line,
    area: `${line} L316,48 L4,48 Z`,
    last: points[points.length - 1]!,
  };
})();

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
      class="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-2xl [--intro-series:#257de0] dark:[--intro-series:#338ced]"
      @open-auto-focus.prevent
    >
      <template v-if="step === 'intro'">
        <div
          class="relative overflow-hidden border-b bg-muted/40 px-8 pt-7 pb-6"
        >
          <!-- Faint dot grid, fading out, for a little depth. -->
          <div
            class="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
          />

          <div class="relative flex flex-col gap-3">
            <span
              class="flex w-fit items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium"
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

          <!-- A chat answer as OrcaQ shows it: thinking, steps, chart. -->
          <div
            aria-hidden="true"
            class="relative mt-5 flex flex-col gap-3 rounded-xl border bg-background p-4 shadow-sm"
          >
            <div
              class="ml-auto w-fit max-w-[80%] rounded-2xl bg-muted px-3.5 py-2 text-xs animate-in fade-in slide-in-from-bottom-1 duration-500 fill-mode-both"
            >
              Chart our monthly revenue this year
            </div>

            <div
              class="flex flex-col gap-1.5 animate-in fade-in duration-500 delay-150 fill-mode-both"
            >
              <span
                class="flex items-center gap-1 text-xs text-muted-foreground"
              >
                Worked for 8s
                <Icon name="hugeicons:arrow-down-01" class="size-3!" />
              </span>
              <ol class="relative flex flex-col gap-1 pl-0.5">
                <span
                  aria-hidden="true"
                  class="absolute top-2 bottom-2 left-[9px] w-px bg-border"
                />
                <li
                  v-for="(previewStep, index) in PREVIEW_STEPS"
                  :key="previewStep.title"
                  class="relative flex items-center gap-2 text-xs animate-in fade-in slide-in-from-left-1 duration-500 fill-mode-both"
                  :style="{ animationDelay: `${250 + index * 120}ms` }"
                >
                  <span
                    class="relative z-10 flex size-[18px] shrink-0 items-center justify-center bg-background"
                  >
                    <Icon
                      :name="previewStep.icon"
                      class="size-3.5! text-muted-foreground"
                    />
                  </span>
                  <span class="shrink-0">{{ previewStep.title }}</span>
                  <span
                    class="min-w-0 truncate text-muted-foreground"
                    :class="previewStep.mono ? 'font-mono text-[11px]' : ''"
                  >
                    {{ previewStep.detail }}
                  </span>
                </li>
              </ol>
            </div>

            <div
              class="rounded-lg border p-3 animate-in fade-in slide-in-from-bottom-2 duration-700 delay-700 fill-mode-both"
            >
              <div class="flex items-baseline justify-between">
                <span class="text-xs font-medium">Monthly revenue, 2026</span>
                <span class="text-[11px] text-muted-foreground">
                  $1.24M · +38% vs 2025
                </span>
              </div>
              <svg viewBox="0 0 320 48" class="mt-2 h-auto w-full">
                <line
                  v-for="gridY in [8, 24, 40]"
                  :key="gridY"
                  x1="0"
                  x2="320"
                  :y1="gridY"
                  :y2="gridY"
                  stroke="var(--border)"
                  stroke-dasharray="2 3"
                />
                <path
                  :d="PREVIEW_CHART.area"
                  fill="var(--intro-series)"
                  fill-opacity="0.12"
                />
                <path
                  :d="PREVIEW_CHART.line"
                  fill="none"
                  stroke="var(--intro-series)"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <circle
                  :cx="PREVIEW_CHART.last.x"
                  :cy="PREVIEW_CHART.last.y"
                  r="4"
                  fill="var(--intro-series)"
                  stroke="var(--background)"
                  stroke-width="2"
                />
              </svg>
              <div
                class="mt-1 flex justify-between text-[10px] text-muted-foreground"
              >
                <span v-for="month in PREVIEW_MONTHS" :key="month">
                  {{ month }}
                </span>
              </div>
            </div>

            <p
              class="text-xs leading-relaxed animate-in fade-in duration-500 delay-1000 fill-mode-both"
            >
              Revenue grew every quarter and peaked in
              <span class="font-medium">December at $118k</span>, more than
              twice January.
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
              class="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50"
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
          class="sticky bottom-0 flex flex-col-reverse gap-2 border-t bg-background px-8 py-4 sm:flex-row sm:items-center sm:justify-between"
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
