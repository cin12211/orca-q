import type { EditorView } from '@codemirror/view';
import type { SyntaxTreeNodeData } from '~/components/base/code-editor/extensions';
import {
  getCurrentStatement,
  getTreeNodes,
} from '~/components/base/code-editor/utils';
import {
  registerRawQueryRunner,
  type RawQueryRunSummary,
  type RawQueryStatementRange,
} from '~/core/composables/useRawQueryRunners';
import type { ExecutedResultItem } from '../types';
import { summarizeResultForAgent } from '../utils/summarizeResultForAgent';

/** How long a run may take before the agent is told to check the tab. */
const RUN_TIMEOUT_MS = 2 * 60_000;

const normalize = (sql: string) =>
  sql.replace(/\s+/g, ' ').replace(/;\s*$/, '').trim().toLowerCase();

/**
 * Lets the AI chat run a statement of this file in this editor: the result
 * lands in the file's result tabs, and a short summary goes back to the agent.
 */
export function useRawQueryAgentRunner(input: {
  fileId: () => string | undefined;
  fileName: () => string;
  getEditorView: () => EditorView | null | undefined;
  executeStatements: (input: {
    currentStatements: SyntaxTreeNodeData[];
  }) => Promise<void>;
  executedResults: Ref<Map<string, ExecutedResultItem>>;
  activeResultTabId: Ref<string | null>;
  isRunning: () => boolean;
}) {
  const requireView = () => {
    const view = input.getEditorView();
    if (!view) throw new Error(`${input.fileName()} is still loading.`);
    return view;
  };

  const resolveStatement = (statement?: string): RawQueryStatementRange => {
    const view = requireView();

    if (!statement?.trim()) {
      const { currentStatements } = getCurrentStatement(view);
      if (currentStatements.length !== 1) {
        throw new Error(
          currentStatements.length
            ? 'Several statements are selected; name the one to run.'
            : `The cursor in ${input.fileName()} is not on a statement; name the one to run.`
        );
      }
      const [current] = currentStatements;
      return { sql: current!.text, from: current!.from, to: current!.to };
    }

    const wanted = normalize(statement);
    const statements = getTreeNodes(view).filter(
      node => node.type === 'Statement' && node.text.trim()
    );
    const match =
      statements.find(node => normalize(node.text) === wanted) ??
      statements.find(node => normalize(node.text).includes(wanted));
    if (!match) {
      throw new Error(
        `No statement in ${input.fileName()} matches it. Read the file and pass the statement as written.`
      );
    }
    return { sql: match.text, from: match.from, to: match.to };
  };

  const waitUntilIdle = async () => {
    const startedAt = Date.now();
    while (input.isRunning() && Date.now() - startedAt < RUN_TIMEOUT_MS) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  };

  const run = async (
    range: RawQueryStatementRange
  ): Promise<RawQueryRunSummary> => {
    const view = requireView();
    if (view.state.doc.sliceString(range.from, range.to) !== range.sql) {
      throw new Error(
        `${input.fileName()} changed before the statement ran. Find it again and retry.`
      );
    }

    // Show what runs, as if the person had put the cursor there.
    view.dispatch({
      selection: { anchor: range.from },
      scrollIntoView: true,
    });

    const before = input.activeResultTabId.value;
    await input.executeStatements({
      currentStatements: [
        { type: 'Statement', from: range.from, to: range.to, text: range.sql },
      ],
    });
    await waitUntilIdle();

    const tabId = input.activeResultTabId.value;
    const item = tabId ? input.executedResults.value.get(tabId) : undefined;
    if (!item || tabId === before) {
      return {
        status: 'not_run',
        note: 'Nothing ran: the person cancelled (connection confirmation or missing variables).',
      };
    }
    return summarizeResultForAgent(item);
  };

  watch(
    input.fileId,
    (fileId, _previous, onCleanup) => {
      if (!fileId) return;
      onCleanup(registerRawQueryRunner(fileId, { resolveStatement, run }));
    },
    { immediate: true }
  );
}
