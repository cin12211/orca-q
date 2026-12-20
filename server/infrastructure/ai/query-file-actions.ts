import type { UIMessageStreamWriter } from 'ai';
import { randomUUID } from 'node:crypto';
import type {
  AgentQueryFileActionAnswer,
  AgentQueryFileActionData,
  QueryFileAction,
} from '~/components/modules/agent/types';
import type {
  McpConfirmRequest,
  McpQueryFileBridge,
} from '~/server/infrastructure/mcp';
import { createPendingApproval } from './cli-agents/approvals';

/**
 * How long the server waits for the chat to do a file action. Running a
 * statement can take a while, and may wait on a variables dialog.
 */
const ACTION_TIMEOUT_MS = 5 * 60_000;

interface PendingAction {
  settle: (answer: AgentQueryFileActionAnswer) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, PendingAction>();

function createPendingAction() {
  const id = randomUUID();
  let resolve!: (answer: AgentQueryFileActionAnswer) => void;
  const result = new Promise<AgentQueryFileActionAnswer>(done => {
    resolve = done;
  });

  const finish = (answer: AgentQueryFileActionAnswer) => {
    const entry = pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(id);
    resolve(answer);
  };

  pending.set(id, {
    settle: finish,
    timer: setTimeout(
      () =>
        finish({
          ok: false,
          error: 'OrcaQ did not answer in time. Is the chat still open?',
        }),
      ACTION_TIMEOUT_MS
    ),
  });

  const cancel = () =>
    finish({ ok: false, error: 'The chat turn ended before the action ran.' });

  return { id, result, cancel };
}

/** The chat's answer to an action; false when it is unknown or answered. */
export function answerQueryFileAction(
  id: string,
  answer: AgentQueryFileActionAnswer
): boolean {
  const entry = pending.get(id);
  if (!entry) return false;
  entry.settle(answer);
  return true;
}

/**
 * Lets the agent's file tools act on the workspace's query files through the
 * chat that sent this turn: each action is streamed to that chat as a
 * transient data part, and the chat posts the result back.
 *
 * `workspaceId` comes from the chat request (its memory resource), never from
 * the agent, and the chat refuses an action for any other workspace.
 */
export function createQueryFileBridge(
  writer: UIMessageStreamWriter,
  input: { workspaceId: string; connectionName: string }
): McpQueryFileBridge & { cancelAll: () => void } {
  const cancels = new Set<() => void>();

  const request = async (
    action: QueryFileAction,
    args: Record<string, unknown>
  ): Promise<unknown> => {
    const call = createPendingAction();
    cancels.add(call.cancel);
    const data: AgentQueryFileActionData = {
      action,
      args,
      workspaceId: input.workspaceId,
    };
    writer.write({
      type: 'data-query-file-action',
      id: call.id,
      data,
      transient: true,
    });

    try {
      const answer = await call.result;
      if (!answer.ok) throw new Error(answer.error);
      return answer.result;
    } finally {
      cancels.delete(call.cancel);
    }
  };

  /** The same card a local agent's data change shows. */
  const confirm = async (req: McpConfirmRequest): Promise<boolean> => {
    const approval = createPendingApproval();
    cancels.add(approval.cancel);
    const card = (state: 'pending' | 'approved' | 'declined') => ({
      state,
      sql: req.sql ?? '',
      title: req.title,
      detail: req.detail,
      confirmLabel: req.confirmLabel,
      connectionName: input.connectionName,
    });

    writer.write({
      type: 'data-cli-approval',
      id: approval.id,
      data: card('pending'),
    });
    try {
      const approved = await approval.result;
      writer.write({
        type: 'data-cli-approval',
        id: approval.id,
        data: card(approved ? 'approved' : 'declined'),
      });
      return approved;
    } finally {
      cancels.delete(approval.cancel);
    }
  };

  return {
    request,
    confirm,
    cancelAll: () => {
      for (const cancel of [...cancels]) cancel();
    },
  };
}
