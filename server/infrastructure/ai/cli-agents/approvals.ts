import { randomUUID } from 'node:crypto';

/** How long a data-change confirmation waits before it counts as declined. */
const APPROVAL_TIMEOUT_MS = 10 * 60_000;

interface PendingApproval {
  resolve: (approved: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, PendingApproval>();

/** Registers a confirmation and resolves when the user answers it. */
export function createPendingApproval(): {
  id: string;
  result: Promise<boolean>;
  cancel: () => void;
} {
  const id = randomUUID();
  let settle!: (approved: boolean) => void;
  const result = new Promise<boolean>(resolve => {
    settle = resolve;
  });

  const finish = (approved: boolean) => {
    const entry = pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(id);
    settle(approved);
  };

  pending.set(id, {
    resolve: finish,
    timer: setTimeout(() => finish(false), APPROVAL_TIMEOUT_MS),
  });

  return { id, result, cancel: () => finish(false) };
}

/** Answers a confirmation; false when it is unknown or already answered. */
export function answerPendingApproval(id: string, approved: boolean): boolean {
  const entry = pending.get(id);
  if (!entry) return false;
  entry.resolve(approved);
  return true;
}
