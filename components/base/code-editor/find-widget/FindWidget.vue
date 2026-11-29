<script setup lang="ts">
import { Icon } from '#components';
import { cn } from '@/lib/utils';
import type { FindToggle, FindWidgetController } from './findWidgetPanel';

const props = defineProps<{
  controller: FindWidgetController;
}>();

const MIN_WIDTH = 320;

const rootRef = ref<HTMLElement>();
const replaceInputRef = ref<HTMLInputElement>();

const state = computed(() => props.controller.state);
const isMac = computed(
  () =>
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
);
const altLabel = computed(() => (isMac.value ? '⌥' : 'Alt+'));
const canReplace = computed(() => !state.value.readOnly);
const showReplace = computed(() => canReplace.value && state.value.replaceOpen);
const navDisabled = computed(() => !state.value.hasMatches);
const rootStyle = computed(() =>
  state.value.width ? { width: `${state.value.width}px` } : undefined
);

const findToggles = computed<
  { key: FindToggle; label: string; title: string; class?: string }[]
>(() => [
  {
    key: 'caseSensitive',
    label: 'Aa',
    title: `Match Case (${altLabel.value}C)`,
  },
  {
    key: 'wholeWord',
    label: 'ab',
    title: `Match Whole Word (${altLabel.value}W)`,
    class: 'underline underline-offset-2',
  },
  {
    key: 'regexp',
    label: '.*',
    title: `Use Regular Expression (${altLabel.value}R)`,
  },
]);

const TOGGLE_KEYS: Record<string, FindToggle> = {
  KeyC: 'caseSensitive',
  KeyW: 'wholeWord',
  KeyR: 'regexp',
  KeyP: 'preserveCase',
  KeyL: 'inSelection',
};

const isModKey = (event: KeyboardEvent) =>
  isMac.value ? event.metaKey : event.ctrlKey;

const onToggle = (key: FindToggle) => {
  props.controller.toggle(key);
};

const onToggleReplace = async () => {
  props.controller.toggleReplace();

  if (state.value.replaceOpen) {
    await nextTick();
    replaceInputRef.value?.focus();
  }
};

const onFindKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Enter') {
    event.preventDefault();

    if (event.altKey) {
      props.controller.selectAll();
    } else if (event.shiftKey) {
      props.controller.findPrevious();
    } else {
      props.controller.findNext();
    }

    return true;
  }

  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();

    if (event.key === 'ArrowUp') {
      props.controller.historyPrevious();
    } else {
      props.controller.historyNext();
    }

    return true;
  }

  return false;
};

const onReplaceKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Enter') {
    return false;
  }

  event.preventDefault();

  if (isModKey(event)) {
    props.controller.replaceAll();
  } else {
    props.controller.replace();
  }

  return true;
};

const onKeydown = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  const isFindInput = target?.hasAttribute('main-field');
  const isReplaceInput = target === replaceInputRef.value;

  // Alt+C / Alt+W / Alt+R / Alt+P / Alt+L, like VS Code (⌥⌘ also works on macOS).
  const toggleKey = event.altKey ? TOGGLE_KEYS[event.code] : undefined;

  if (toggleKey && !event.shiftKey && !event.ctrlKey) {
    event.preventDefault();

    if (toggleKey !== 'preserveCase' || canReplace.value) {
      onToggle(toggleKey);
    }

    return;
  }

  if (isFindInput && onFindKeydown(event)) {
    return;
  }

  if (isReplaceInput && onReplaceKeydown(event)) {
    return;
  }

  if (event.key === 'Escape') {
    event.preventDefault();
    props.controller.close();

    return;
  }

  if (props.controller.runScopeKeys(event)) {
    event.preventDefault();
  }
};

const onResizeStart = (event: PointerEvent) => {
  const root = rootRef.value;

  if (!root) {
    return;
  }

  event.preventDefault();

  const startX = event.clientX;
  const startWidth = root.getBoundingClientRect().width;
  const editorWidth =
    root.closest('.cm-editor')?.getBoundingClientRect().width ?? Infinity;
  const maxWidth = Math.max(MIN_WIDTH, editorWidth - 28);

  const onMove = (moveEvent: PointerEvent) => {
    const next = startWidth + (startX - moveEvent.clientX);

    props.controller.setWidth(Math.min(maxWidth, Math.max(MIN_WIDTH, next)));
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
};

const onResizeReset = () => {
  props.controller.setWidth(null);
};
</script>

<template>
  <div
    ref="rootRef"
    class="cm-find-widget relative flex items-start gap-0.5 rounded-md border bg-popover p-1 pl-0 text-popover-foreground shadow-md"
    :style="rootStyle"
    role="search"
    aria-label="Find and replace"
    @keydown="onKeydown"
  >
    <div
      class="absolute inset-y-0 left-0 w-1 cursor-ew-resize rounded-l-md hover:bg-primary/40"
      title="Drag to resize, double-click to reset"
      data-testid="find-widget-sash"
      @pointerdown="onResizeStart"
      @dblclick="onResizeReset"
    />

    <button
      v-if="canReplace"
      type="button"
      class="find-widget-icon-btn ml-1 self-stretch h-auto!"
      :title="showReplace ? 'Hide Replace' : 'Toggle Replace'"
      :aria-expanded="showReplace"
      aria-label="Toggle Replace"
      data-testid="find-widget-toggle-replace"
      @click="onToggleReplace"
    >
      <Icon
        :name="
          showReplace ? 'hugeicons:arrow-down-01' : 'hugeicons:arrow-right-01'
        "
        class="size-3.5!"
      />
    </button>
    <div v-else class="w-2 shrink-0" />

    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <div class="flex items-center gap-1">
        <div
          :class="
            cn(
              'find-widget-field',
              state.invalid &&
                'border-destructive! focus-within:ring-destructive/40!'
            )
          "
        >
          <input
            main-field="true"
            type="text"
            class="find-widget-input"
            placeholder="Find"
            title="Find (↑↓ for history)"
            aria-label="Find"
            spellcheck="false"
            autocomplete="off"
            :value="state.search"
            data-testid="find-widget-search"
            @input="
              controller.setSearch(($event.target as HTMLInputElement).value)
            "
          />
          <button
            v-for="toggle in findToggles"
            :key="toggle.key"
            type="button"
            :class="
              cn(
                'find-widget-toggle',
                toggle.class,
                state[toggle.key] && 'find-widget-toggle--on'
              )
            "
            :title="toggle.title"
            :aria-label="toggle.title"
            :aria-pressed="!!state[toggle.key]"
            :data-testid="`find-widget-${toggle.key}`"
            @click="onToggle(toggle.key)"
          >
            {{ toggle.label }}
          </button>
        </div>

        <span
          :class="
            cn(
              'w-[4.75rem] shrink-0 truncate px-1 text-xs',
              !state.search
                ? 'text-muted-foreground/50'
                : state.hasMatches
                  ? 'text-muted-foreground'
                  : 'text-destructive'
            )
          "
          aria-live="polite"
          data-testid="find-widget-count"
        >
          {{ state.matchLabel }}
        </span>

        <button
          type="button"
          class="find-widget-icon-btn"
          title="Previous Match (Shift+Enter)"
          aria-label="Previous Match"
          :disabled="navDisabled"
          data-testid="find-widget-previous"
          @click="controller.findPrevious()"
        >
          <Icon name="hugeicons:arrow-up-02" class="size-4!" />
        </button>
        <button
          type="button"
          class="find-widget-icon-btn"
          title="Next Match (Enter)"
          aria-label="Next Match"
          :disabled="navDisabled"
          data-testid="find-widget-next"
          @click="controller.findNext()"
        >
          <Icon name="hugeicons:arrow-down-02" class="size-4!" />
        </button>
        <button
          type="button"
          :class="
            cn(
              'find-widget-icon-btn',
              state.inSelection && 'find-widget-toggle--on'
            )
          "
          :title="`Find in Selection (${altLabel}L)`"
          aria-label="Find in Selection"
          :aria-pressed="state.inSelection"
          data-testid="find-widget-inSelection"
          @click="onToggle('inSelection')"
        >
          <Icon name="hugeicons:text-align-left" class="size-4!" />
        </button>
        <button
          type="button"
          class="find-widget-icon-btn"
          title="Close (Escape)"
          aria-label="Close"
          data-testid="find-widget-close"
          @click="controller.close()"
        >
          <Icon name="hugeicons:cancel-01" class="size-4!" />
        </button>
      </div>

      <div v-if="showReplace" class="flex items-center gap-1">
        <div class="find-widget-field">
          <input
            ref="replaceInputRef"
            type="text"
            class="find-widget-input"
            placeholder="Replace"
            aria-label="Replace"
            spellcheck="false"
            autocomplete="off"
            :value="state.replace"
            data-testid="find-widget-replace"
            @input="
              controller.setReplace(($event.target as HTMLInputElement).value)
            "
          />
          <button
            type="button"
            :class="
              cn(
                'find-widget-toggle',
                state.preserveCase && 'find-widget-toggle--on'
              )
            "
            :title="`Preserve Case (${altLabel}P)`"
            aria-label="Preserve Case"
            :aria-pressed="state.preserveCase"
            data-testid="find-widget-preserveCase"
            @click="onToggle('preserveCase')"
          >
            AB
          </button>
        </div>

        <button
          type="button"
          class="find-widget-icon-btn"
          title="Replace (Enter)"
          aria-label="Replace"
          :disabled="navDisabled"
          data-testid="find-widget-replace-one"
          @click="controller.replace()"
        >
          <Icon name="hugeicons:replace" class="size-4!" />
        </button>
        <button
          type="button"
          class="find-widget-icon-btn"
          :title="`Replace All (${isMac ? '⌘' : 'Ctrl+'}Enter)`"
          aria-label="Replace All"
          :disabled="navDisabled"
          data-testid="find-widget-replace-all"
          @click="controller.replaceAll()"
        >
          <Icon name="hugeicons:replace-all" class="size-4!" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cm-find-widget {
  width: 26rem;
  max-width: calc(100% - 1rem);
  font-family: var(--font-sans, inherit);
}

.find-widget-field {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: 1px;
  height: 1.625rem;
  padding-right: 2px;
  border: 1px solid var(--input);
  border-radius: calc(var(--radius) - 4px);
  background: var(--background);
  transition: box-shadow 120ms ease;
}

.find-widget-field:focus-within {
  border-color: var(--ring);
  box-shadow: 0 0 0 2px color-mix(in oklab, var(--ring) 35%, transparent);
}

.find-widget-input {
  min-width: 0;
  flex: 1 1 auto;
  height: 100%;
  padding: 0 0.375rem;
  border: none;
  outline: none;
  background: transparent;
  font-size: var(--text-xs);
  color: inherit;
}

.find-widget-input::placeholder {
  color: var(--muted-foreground);
}

.find-widget-toggle {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: 1.375rem;
  height: 1.25rem;
  padding: 0 0.25rem;
  border: 1px solid transparent;
  border-radius: calc(var(--radius) - 5px);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 0.6875rem;
  line-height: 1;
  color: var(--muted-foreground);
  cursor: pointer;
}

.find-widget-toggle:hover {
  background: var(--accent);
  color: var(--accent-foreground);
}

.find-widget-toggle--on,
.find-widget-toggle--on:hover {
  border-color: var(--primary);
  background: color-mix(in oklab, var(--primary) 18%, transparent);
  color: var(--foreground);
}

.find-widget-icon-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border: 1px solid transparent;
  border-radius: calc(var(--radius) - 4px);
  color: var(--foreground);
  cursor: pointer;
}

.find-widget-icon-btn:hover:not(:disabled) {
  background: var(--accent);
  color: var(--accent-foreground);
}

.find-widget-icon-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
