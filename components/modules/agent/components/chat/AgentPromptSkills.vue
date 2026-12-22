<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import {
  PromptInputHeader,
  usePromptInput,
} from '@/components/ai-elements/prompt-input';
import type { AiSkill } from '~/core/types/ai.types';

/**
 * Skills picked with "/" for the next message: typing "/" at the start of a
 * word opens the list above the box, and a pick becomes a chip. Lives under
 * PromptInput to read and edit its text.
 */
const props = defineProps<{ skills: AiSkill[] }>();
const selected = defineModel<string[]>({ default: () => [] });

const { textInput, setTextInput } = usePromptInput();

/** "/" and what follows it, at the end of the text. */
const SLASH = /(^|\s)\/([a-z0-9-]*)$/;

const rootRef = ref<HTMLElement | null>(null);
const dismissedAt = ref<string | null>(null);
const highlighted = ref(0);

const query = computed(() => {
  if (!props.skills.length) return null;
  const match = textInput.value.match(SLASH);
  return match ? (match[2] ?? '') : null;
});

const matches = computed(() => {
  if (query.value === null) return [];
  const q = query.value;
  return props.skills
    .filter(skill => !selected.value.includes(skill.name))
    .filter(
      skill =>
        skill.name.includes(q) ||
        skill.description.toLowerCase().includes(q.replace(/-/g, ' '))
    )
    .sort(
      (a, b) =>
        Number(b.name.startsWith(q)) - Number(a.name.startsWith(q)) ||
        a.name.localeCompare(b.name)
    );
});

const isOpen = computed(
  () =>
    query.value !== null &&
    matches.value.length > 0 &&
    dismissedAt.value !== textInput.value
);

watch(query, () => {
  highlighted.value = 0;
});

/**
 * The list floats above the box, outside the chat's scroll and clip areas,
 * so it is placed on the page from the box's own position.
 */
const position = ref({ left: 0, bottom: 0, width: 0 });
const place = () => {
  const rect = rootRef.value?.closest('form')?.getBoundingClientRect();
  if (!rect) return;
  position.value = {
    left: rect.left,
    bottom: window.innerHeight - rect.top + 8,
    width: Math.min(rect.width, 448),
  };
};
watch(isOpen, open => {
  if (open) place();
});
useEventListener(window, 'resize', () => isOpen.value && place());

const textarea = () =>
  rootRef.value
    ?.closest('form')
    ?.querySelector<HTMLTextAreaElement>('textarea[name="message"]');

const pick = (skill: AiSkill) => {
  setTextInput(textInput.value.replace(SLASH, '$1'));
  if (!selected.value.includes(skill.name)) {
    selected.value = [...selected.value, skill.name];
  }
  nextTick(() => textarea()?.focus());
};

const remove = (name: string) => {
  selected.value = selected.value.filter(item => item !== name);
};

/** The Skills button: starts a "/" so the list opens. */
const openPicker = () => {
  const text = textInput.value;
  if (!SLASH.test(text)) {
    setTextInput(text && !/\s$/.test(text) ? `${text} /` : `${text}/`);
  }
  dismissedAt.value = null;
  nextTick(() => textarea()?.focus());
};

const onKeydown = (event: KeyboardEvent) => {
  if (!isOpen.value) return;
  const count = matches.value.length;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    event.stopPropagation();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    highlighted.value = (highlighted.value + step + count) % count;
  } else if (
    (event.key === 'Enter' && !event.shiftKey && !event.isComposing) ||
    event.key === 'Tab'
  ) {
    event.preventDefault();
    event.stopPropagation();
    const skill = matches.value[highlighted.value];
    if (skill) pick(skill);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    dismissedAt.value = textInput.value;
  }
};

let form: HTMLFormElement | null = null;
onMounted(() => {
  form = rootRef.value?.closest('form') ?? null;
  // Capture: runs before the textarea's own Enter-to-send.
  form?.addEventListener('keydown', onKeydown, true);
});
onBeforeUnmount(() => {
  form?.removeEventListener('keydown', onKeydown, true);
});

defineExpose({ openPicker });
</script>

<template>
  <div ref="rootRef" class="relative w-full">
    <Teleport to="body">
      <div
        v-if="isOpen"
        class="fixed z-50 overflow-hidden rounded-xl border bg-popover p-1 shadow-lg"
        :style="{
          left: `${position.left}px`,
          bottom: `${position.bottom}px`,
          width: `${position.width}px`,
        }"
        role="listbox"
        aria-label="Skills"
        data-testid="agent-skill-picker"
      >
        <p class="px-2 pt-1 pb-1.5 text-[11px] text-muted-foreground">
          Skills · ↑↓ to move, Enter to attach, Esc to close
        </p>
        <button
          v-for="(skill, index) in matches"
          :key="skill.id"
          type="button"
          role="option"
          :aria-selected="index === highlighted"
          class="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left"
          :class="index === highlighted ? 'bg-accent' : 'hover:bg-accent/60'"
          @mousedown.prevent="pick(skill)"
          @mouseenter="highlighted = index"
        >
          <Icon
            name="hugeicons:magic-wand-01"
            class="mt-0.5 size-4! shrink-0 text-muted-foreground"
          />
          <span class="flex min-w-0 flex-col">
            <span class="font-mono text-xs font-medium">/{{ skill.name }}</span>
            <span class="line-clamp-1 text-xs text-muted-foreground">
              {{ skill.description }}
            </span>
          </span>
        </button>
      </div>
    </Teleport>

    <PromptInputHeader v-if="selected.length" class="gap-1.5 px-2.5 pt-2.5">
      <span
        v-for="name in selected"
        :key="name"
        class="flex h-7 items-center gap-1.5 rounded-lg border bg-muted/50 pr-1 pl-2 font-mono text-xs"
        data-testid="agent-prompt-skill"
      >
        <Icon
          name="hugeicons:magic-wand-01"
          class="size-3.5! shrink-0 text-muted-foreground"
        />
        /{{ name }}
        <button
          type="button"
          class="flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
          :aria-label="`Remove /${name}`"
          @click="remove(name)"
        >
          <Icon name="hugeicons:cancel-01" class="size-3!" />
        </button>
      </span>
    </PromptInputHeader>
  </div>
</template>
