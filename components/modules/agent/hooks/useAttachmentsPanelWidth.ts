import { useStorage } from '@vueuse/core';
import type { Ref } from 'vue';

const MIN_WIDTH = 260;
/** The chat column keeps at least this much room. */
const MIN_CHAT_WIDTH = 420;
const DEFAULT_WIDTH = 340;

/**
 * Width of the Attachments panel beside the chat, dragged from its left edge
 * and kept between visits.
 */
export function useAttachmentsPanelWidth(container: Ref<HTMLElement | null>) {
  const width = useStorage('orcaq-agent-attachments-width', DEFAULT_WIDTH);
  const isResizing = ref(false);

  const clamp = (value: number) => {
    const total = container.value?.clientWidth ?? value + MIN_CHAT_WIDTH;
    const max = Math.max(MIN_WIDTH, total - MIN_CHAT_WIDTH);
    return Math.round(Math.min(Math.max(value, MIN_WIDTH), max));
  };

  const startResize = (event: PointerEvent) => {
    const root = container.value;
    if (!root) return;
    event.preventDefault();
    isResizing.value = true;
    const right = root.getBoundingClientRect().right;

    const onMove = (move: PointerEvent) => {
      width.value = clamp(right - move.clientX);
    };
    const onUp = () => {
      isResizing.value = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  /** Arrow keys on the handle, for keyboard users. */
  const nudge = (delta: number) => {
    width.value = clamp(width.value + delta);
  };

  const reset = () => {
    width.value = clamp(DEFAULT_WIDTH);
  };

  return { width, isResizing, startResize, nudge, reset };
}
