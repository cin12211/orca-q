import { acceptCompletion, startCompletion } from '@codemirror/autocomplete';
import { sql, type SQLNamespace } from '@codemirror/lang-sql';
import type { Extension } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import {
  type DatabaseClientType,
  isPostgresCompatibleClientType,
} from '~/core/constants/database-client-type';
import { resolveHighlightDialect } from '../states/sqlParserConfig';
import { pgKeywordCompletion } from '../utils/pgKeywordCompletion';
import { sqlAutoCompletion } from './customAutoCompleteUi';

export interface SqlLanguageOptions {
  dbType?: DatabaseClientType | null;
  schema?: SQLNamespace;
  defaultSchema?: string;
}

/**
 * The SQL language every OrcaQ SQL editor uses: the connection's highlight
 * dialect, upper-case keywords and, for PostgreSQL-compatible databases,
 * documented keyword completions.
 */
export function createSqlLanguage({
  dbType,
  schema,
  defaultSchema,
}: SqlLanguageOptions = {}) {
  return sql({
    dialect: resolveHighlightDialect(dbType ?? undefined),
    upperCaseKeywords: true,
    keywordCompletion:
      !dbType || isPostgresCompatibleClientType(dbType)
        ? pgKeywordCompletion
        : undefined,
    schema,
    defaultSchema,
  });
}

/** `Mod-i` opens suggestions, `Tab` accepts the selected one. */
export const sqlCompletionKeymap = keymap.of([
  { key: 'Mod-i', run: startCompletion },
  { key: 'Tab', run: acceptCompletion },
]);

/**
 * A ready SQL editor setup for small editors (forms, dialogs): the shared
 * language, the OrcaQ suggestion popup and its keys. Raw Query builds on the
 * same pieces with its own compartments.
 */
export function sqlEditorExtensions(
  options: SqlLanguageOptions = {}
): Extension[] {
  return [
    sqlCompletionKeymap,
    createSqlLanguage(options),
    ...sqlAutoCompletion(),
  ];
}
