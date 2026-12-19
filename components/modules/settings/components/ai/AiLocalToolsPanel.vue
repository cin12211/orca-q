<script setup lang="ts">
import {
  AiLocalToolAuthState,
  AiLocalToolChatSupport,
  type AiLocalToolId,
  type AiLocalToolsScanResponse,
} from '~/core/types/ai.types';

defineProps<{
  scan: AiLocalToolsScanResponse | null;
  enabledTools: AiLocalToolId[];
  isScanning: boolean;
  scanError?: string | null;
}>();

const emit = defineEmits<{
  scan: [];
  toggle: [toolId: AiLocalToolId, enabled: boolean];
}>();

const expanded = ref<Set<string>>(new Set());

const toggleDetails = (id: string) => {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = next;
};

const AUTH_LABEL: Record<AiLocalToolAuthState, string> = {
  [AiLocalToolAuthState.SignedIn]: 'Signed in',
  [AiLocalToolAuthState.SignedOut]: 'Signed out',
  [AiLocalToolAuthState.Unknown]: 'Sign-in unknown',
};
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-start justify-between gap-4">
      <div class="flex flex-col gap-0.5">
        <p class="text-sm">AI tools on this machine</p>
        <p class="text-xs text-muted-foreground">
          OrcaQ can run chats on Claude Code, Codex, Gemini CLI or OpenCode with
          the account you already signed in with. The scan only checks which
          programs and config files exist and asks each CLI whether it is signed
          in and which models it offers. It never opens your config files or
          reads API keys.
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        :disabled="isScanning"
        @click="emit('scan')"
      >
        <Icon
          :name="isScanning ? 'hugeicons:loading-03' : 'hugeicons:ai-scan'"
          class="size-4!"
          :class="isScanning ? 'animate-spin' : ''"
        />
        {{ scan ? 'Scan again' : 'Scan this machine' }}
      </Button>
    </div>

    <p v-if="scanError" class="text-xs text-destructive">{{ scanError }}</p>

    <template v-if="scan">
      <div
        v-for="tool in scan.tools"
        :key="tool.id"
        class="flex flex-col gap-1.5 rounded-md border px-3 py-2"
        :class="tool.found ? '' : 'opacity-60'"
      >
        <div class="flex items-center gap-2">
          <Icon :name="tool.icon" class="size-4! shrink-0" />
          <div class="flex min-w-0 flex-1 flex-col">
            <span class="flex items-center gap-2">
              <span class="text-sm">{{ tool.label }}</span>
              <Badge v-if="!tool.found" variant="outline">Not found</Badge>
              <Badge
                v-else-if="
                  tool.chatSupport === AiLocalToolChatSupport.DetectOnly
                "
                variant="outline"
              >
                Detected only
              </Badge>
              <Badge
                v-else
                variant="outline"
                :class="
                  tool.auth === AiLocalToolAuthState.SignedOut
                    ? 'text-amber-600'
                    : ''
                "
              >
                {{ AUTH_LABEL[tool.auth] }}
              </Badge>
            </span>
            <span class="truncate text-xs text-muted-foreground">
              <template v-if="tool.found">
                {{ tool.version || tool.appPath || tool.binaryPath }}
              </template>
              <template v-else>Not installed</template>
            </span>
          </div>
          <Button size="xs" variant="ghost" @click="toggleDetails(tool.id)">
            What was checked
          </Button>
          <Switch
            v-if="
              tool.found &&
              tool.chatSupport === AiLocalToolChatSupport.Supported
            "
            :model-value="enabledTools.includes(tool.id)"
            class="cursor-pointer"
            @update:model-value="emit('toggle', tool.id, $event)"
          />
        </div>

        <p v-if="tool.note && tool.found" class="text-xs text-muted-foreground">
          {{ tool.note }}
        </p>
        <p
          v-if="tool.auth === AiLocalToolAuthState.SignedOut"
          class="text-xs text-amber-600"
        >
          Sign in from a terminal first (for example
          <code>{{ tool.authSource?.split(' ')[0] }} login</code>).
        </p>

        <div
          v-if="expanded.has(tool.id)"
          class="flex flex-col gap-1 rounded bg-muted/40 px-2 py-1.5 text-[11px]"
        >
          <span v-if="tool.binaryPath" class="font-mono"
            >Program: {{ tool.binaryPath }}</span
          >
          <span v-if="tool.appPath" class="font-mono"
            >App: {{ tool.appPath }}</span
          >
          <span
            v-for="command in tool.commandsRun"
            :key="command"
            class="font-mono"
          >
            Ran: {{ command }}
          </span>
          <span
            v-for="checked in tool.checkedPaths"
            :key="checked.path"
            class="font-mono"
          >
            {{ checked.exists ? 'Exists' : 'Missing' }} (not opened):
            {{ checked.path }}
          </span>
        </div>
      </div>
    </template>
  </div>
</template>
