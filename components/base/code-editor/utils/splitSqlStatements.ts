import { DatabaseClientType } from '~/core/constants/database-client-type';
import {
  type EInitializationErrorMode,
  type IConnectionInitialization,
} from '~/core/types/entities/connection.entity';
import { resolveParserDialect } from '../states/sqlParserConfig';

const COMMENT_PATTERN = /--[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\//g;

const hasCode = (text: string) => text.replace(COMMENT_PATTERN, '').trim();

const stripTrailingSemicolon = (text: string) =>
  text.trim().replace(/;\s*$/, '').trim();

interface SqlFragment {
  from: number;
  to: number;
}

const PLSQL_BLOCK_START = /^(DECLARE|BEGIN)\b/i;
// `END;` / `END label;` closes a block; `END IF`, `END LOOP`, `END CASE` do not.
const PLSQL_BLOCK_END =
  /^END(\s+(?!IF\b|LOOP\b|CASE\b)[A-Za-z_][\w$#]*)?\s*;?$/i;
const QUOTED = /'(?:[^']|'')*'/g;

const countBegins = (text: string) =>
  (text.replace(QUOTED, "''").match(/\bBEGIN\b/gi) ?? []).length;

/**
 * lang-sql splits Oracle PL/SQL blocks at every inner `;`. Merge each
 * `DECLARE`/`BEGIN` … matching `END;` back into one fragment.
 */
function mergePlsqlBlocks(sql: string, fragments: SqlFragment[]) {
  const merged: SqlFragment[] = [];
  let block: SqlFragment | undefined;
  let depth = 0;

  for (const fragment of fragments) {
    const text = sql.slice(fragment.from, fragment.to).trim();

    if (!block) {
      if (!PLSQL_BLOCK_START.test(text)) {
        merged.push(fragment);
        continue;
      }
      block = { ...fragment };
      depth = 0;
    } else {
      block.to = fragment.to;
    }

    depth += countBegins(text);
    if (PLSQL_BLOCK_END.test(text)) depth -= 1;

    if (depth <= 0 && PLSQL_BLOCK_END.test(text)) {
      merged.push(block);
      block = undefined;
    }
  }

  if (block) merged.push(block);
  return merged;
}

const isPlsqlBlock = (text: string) => PLSQL_BLOCK_START.test(text);

/**
 * Splits a whole SQL text into statements with the same lang-sql parser the
 * editor uses, so semicolons inside strings, comments and `$$` bodies do not
 * split a statement. Returns trimmed texts without the trailing `;`, dropping
 * fragments that hold only comments.
 */
export function splitSqlStatements(
  sql: string,
  dbType?: DatabaseClientType
): string[] {
  if (!hasCode(sql)) return [];

  const tree = resolveParserDialect(dbType).language.parser.parse(sql);
  let fragments: SqlFragment[] = [];
  let child = tree.topNode.firstChild;

  while (child) {
    if (child.type.name === 'Statement') {
      fragments.push({ from: child.from, to: child.to });
    }
    child = child.nextSibling;
  }

  const isOracle = dbType === DatabaseClientType.ORACLE;
  if (isOracle) fragments = mergePlsqlBlocks(sql, fragments);

  return fragments
    .map(({ from, to }) => {
      const raw = sql.slice(from, to).trim();
      // A PL/SQL block needs its final `END;` semicolon to run.
      if (isOracle && isPlsqlBlock(raw)) {
        return raw.endsWith(';') ? raw : `${raw};`;
      }
      return stripTrailingSemicolon(raw);
    })
    .filter(text => hasCode(text));
}

/**
 * Builds the stored Initialization SQL config, or `undefined` when the text
 * holds no statement (the feature is then off for the connection).
 */
export function buildConnectionInitialization(
  sql: string,
  onError: EInitializationErrorMode,
  dbType?: DatabaseClientType
): IConnectionInitialization | undefined {
  const statements = splitSqlStatements(sql, dbType);
  if (!statements.length) return undefined;

  return { sql, statements, onError };
}
