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
    text: 'It reads your schema, writes the SQL and runs it.',
  },
  {
    icon: 'hugeicons:chart-line-data-02',
    title: 'Charts and ERDs',
    text: 'Any result as a chart, a diagram or a file.',
  },
  {
    icon: 'hugeicons:file-edit',
    title: 'In your query files',
    text: 'Creates, edits and runs Raw Query files.',
  },
  {
    icon: 'hugeicons:security-check',
    title: 'You stay in control',
    text: 'Changes to data wait for your OK.',
  },
] as const;

const PREVIEW_STEPS = ['Read 4 tables', 'Ran 2 queries', 'Drew a chart'];

const PREVIEW_CUSTOMERS = [
  { name: 'Acme Corp', total: '$48.2k', share: 100 },
  { name: 'Northwind', total: '$36.9k', share: 77 },
  { name: 'Globex', total: '$29.4k', share: 61 },
];

/** Monthly revenue for the preview chart, drawn as a line over an area. */
const PREVIEW_CHART = (() => {
  const values = [52, 58, 55, 66, 71, 69, 80, 86, 83, 95, 104, 118];
  const max = Math.max(...values);
  const min = Math.min(...values) - 12;
  const points = values.map((value, index) => ({
    x: (index / (values.length - 1)) * 240,
    y: 60 - ((value - min) / (max - min)) * 54,
  }));
  const line = points
    .map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`)
    .join(' ');
  return {
    line,
    area: `${line} L240,64 L0,64 Z`,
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
      :class="step === 'intro' ? '[&_[data-slot=dialog-close]]:text-white' : ''"
      class="max-h-[92vh] gap-0 overflow-y-auto p-0 sm:max-w-3xl"
      @open-auto-focus.prevent
    >
      <template v-if="step === 'intro'">
        <div
          class="relative overflow-hidden bg-neutral-950 px-8 pt-7 pb-6 text-white"
        >
          <!-- Faint grid and a soft light, so the dark hero has depth. -->
          <div
            class="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
          />
          <div
            class="pointer-events-none absolute -top-32 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-emerald-400/15 blur-3xl"
          />

          <div class="relative flex flex-col items-center gap-3 text-center">
            <span
              class="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-emerald-300"
            >
              <Icon name="hugeicons:sparkles" class="size-3.5!" />
              New in OrcaQ
            </span>
            <DialogTitle
              class="text-[28px] leading-tight font-semibold tracking-tight"
            >
              Talk to your database.
            </DialogTitle>
            <DialogDescription class="max-w-md text-sm text-neutral-400">
              Ask in plain words. Get the SQL, the result and a chart in
              seconds, on every connection, with the AI you already use.
            </DialogDescription>
            <div class="mt-2 flex items-center gap-2">
              <Button
                size="sm"
                class="bg-white text-neutral-900 hover:bg-neutral-200"
                @click="startSetup"
              >
                Set up AI
                <Icon name="hugeicons:arrow-right-02" class="size-4!" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                class="text-neutral-300 hover:bg-white/10 hover:text-white"
                @click="finish"
              >
                Maybe later
              </Button>
            </div>
            <p class="text-[11px] text-neutral-500">
              Runs on Claude Code, Codex, Gemini CLI, OpenCode or your own API
              key.
            </p>
          </div>

          <!-- A preview of a real answer: steps, result, chart, approval. -->
          <div
            aria-hidden="true"
            class="relative mx-auto mt-5 max-w-xl overflow-hidden rounded-xl border border-white/10 bg-neutral-900/90 text-left shadow-2xl shadow-black/40"
          >
            <div
              class="flex items-center gap-2 border-b border-white/10 px-3.5 py-2 text-[11px] text-neutral-400"
            >
              <span class="flex gap-1">
                <span class="size-2 rounded-full bg-white/15" />
                <span class="size-2 rounded-full bg-white/15" />
                <span class="size-2 rounded-full bg-white/15" />
              </span>
              <Icon name="hugeicons:ai-magic" class="ml-1 size-3.5!" />
              AI chat
              <span class="ml-auto flex items-center gap-1">
                <span class="size-1.5 rounded-full bg-emerald-400" />
                shop_prod
              </span>
            </div>

            <div class="flex flex-col gap-3 p-4">
              <div
                class="ml-auto w-fit max-w-[85%] rounded-2xl bg-white/10 px-3.5 py-2 text-xs animate-in fade-in slide-in-from-bottom-1 duration-500 fill-mode-both"
              >
                How did revenue grow this year, and who are our top customers?
              </div>

              <div
                class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-400 animate-in fade-in duration-500 delay-200 fill-mode-both"
              >
                <span
                  v-for="stepLabel in PREVIEW_STEPS"
                  :key="stepLabel"
                  class="flex items-center gap-1"
                >
                  <Icon
                    name="hugeicons:tick-02"
                    class="size-3.5! text-emerald-400"
                  />
                  {{ stepLabel }}
                </span>
              </div>

              <div
                class="grid gap-3 sm:grid-cols-[1.35fr_1fr] animate-in fade-in slide-in-from-bottom-2 duration-700 delay-300 fill-mode-both"
              >
                <div
                  class="rounded-lg border border-white/10 bg-white/[0.03] p-3"
                >
                  <div class="flex items-baseline justify-between">
                    <span class="text-[11px] text-neutral-400">
                      Revenue, 2026
                    </span>
                    <span class="text-[11px] font-medium text-emerald-400">
                      +38% YoY
                    </span>
                  </div>
                  <p class="mt-0.5 text-lg font-semibold tracking-tight">
                    $1.24M
                  </p>
                  <svg
                    viewBox="0 0 240 64"
                    class="mt-1 h-auto w-full overflow-visible"
                  >
                    <defs>
                      <linearGradient
                        id="ai-intro-area"
                        x1="0"
                        x2="0"
                        y1="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stop-color="#34d399"
                          stop-opacity="0.35"
                        />
                        <stop
                          offset="100%"
                          stop-color="#34d399"
                          stop-opacity="0"
                        />
                      </linearGradient>
                    </defs>
                    <path :d="PREVIEW_CHART.area" fill="url(#ai-intro-area)" />
                    <path
                      :d="PREVIEW_CHART.line"
                      fill="none"
                      stroke="#34d399"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                    <circle
                      :cx="PREVIEW_CHART.last.x"
                      :cy="PREVIEW_CHART.last.y"
                      r="3.5"
                      fill="#34d399"
                      stroke="#171717"
                      stroke-width="2"
                    />
                  </svg>
                  <div
                    class="mt-1 flex justify-between text-[10px] text-neutral-500"
                  >
                    <span>Jan</span><span>Apr</span><span>Jul</span>
                    <span>Oct</span><span>Dec</span>
                  </div>
                </div>

                <div
                  class="rounded-lg border border-white/10 bg-white/[0.03] p-3"
                >
                  <span class="text-[11px] text-neutral-400"
                    >Top customers</span
                  >
                  <div class="mt-2 flex flex-col gap-2">
                    <div
                      v-for="row in PREVIEW_CUSTOMERS"
                      :key="row.name"
                      class="flex flex-col gap-1"
                    >
                      <div class="flex justify-between text-[11px]">
                        <span>{{ row.name }}</span>
                        <span class="tabular-nums text-neutral-400">
                          {{ row.total }}
                        </span>
                      </div>
                      <div class="h-1.5 rounded-full bg-white/5">
                        <div
                          class="h-full rounded-full bg-emerald-400/80"
                          :style="{ width: `${row.share}%` }"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div
                class="flex items-center gap-2.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 animate-in fade-in slide-in-from-bottom-2 duration-700 delay-500 fill-mode-both"
              >
                <Icon
                  name="hugeicons:alert-02"
                  class="size-4! shrink-0 text-amber-300"
                />
                <div class="flex min-w-0 flex-1 flex-col">
                  <span class="text-xs font-medium">
                    Tag the top 3 as VIP customers?
                  </span>
                  <code class="truncate text-[10px] text-neutral-400">
                    UPDATE customers SET tier = 'vip' WHERE id IN (…)
                  </code>
                </div>
                <span class="rounded-md px-2 py-1 text-[11px] text-neutral-400">
                  Decline
                </span>
                <span
                  class="rounded-md bg-white px-2 py-1 text-[11px] font-medium text-neutral-900"
                >
                  Allow
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="grid gap-x-5 gap-y-4 px-8 py-5 sm:grid-cols-4">
          <div
            v-for="feature in FEATURES"
            :key="feature.title"
            class="flex flex-col gap-2"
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
