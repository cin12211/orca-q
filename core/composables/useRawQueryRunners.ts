/**
 * Open raw-query editors register here so the AI chat can find a statement in
 * a file and run it in that file's editor, as if the person pressed Execute
 * current. Only an editor that is mounted can do it, so the chat opens the
 * file's tab first and waits for its runner.
 */

/** A statement in a file: its text and where it sits. */
export interface RawQueryStatementRange {
  sql: string;
  from: number;
  to: number;
}

/** What the agent learns from a run; the full result stays in the tab. */
export interface RawQueryRunSummary {
  status: 'success' | 'error' | 'not_run';
  rowCount?: number;
  queryTimeMs?: number;
  columns?: string[];
  /** The first rows, values cut short. */
  rows?: Record<string, unknown>[];
  truncated?: boolean;
  error?: string;
  note?: string;
}

export interface RawQueryRunner {
  /** The statement at the cursor, or the one whose text matches `statement`. */
  resolveStatement(statement?: string): RawQueryStatementRange;
  run(range: RawQueryStatementRange): Promise<RawQueryRunSummary>;
}

const runners = new Map<string, RawQueryRunner>();

/** Registers a file's runner; the returned function removes it. */
export function registerRawQueryRunner(
  fileId: string,
  runner: RawQueryRunner
): () => void {
  runners.set(fileId, runner);
  return () => {
    if (runners.get(fileId) === runner) runners.delete(fileId);
  };
}

/** Resolves once the file's editor is mounted, or null after `timeoutMs`. */
export async function waitForRawQueryRunner(
  fileId: string,
  timeoutMs = 8_000
): Promise<RawQueryRunner | null> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const runner = runners.get(fileId);
    if (runner) return runner;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return runners.get(fileId) ?? null;
}
