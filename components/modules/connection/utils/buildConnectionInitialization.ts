import type {
  EInitializationErrorMode,
  IConnectionInitialization,
} from '../types';

const SQL_COMMENTS = /--[^\n]*|\/\*[\s\S]*?\*\//g;

/**
 * Builds the stored Initialization SQL config. The text is kept exactly as
 * typed and runs as one block; `undefined` when it holds only whitespace or
 * comments (the feature is then off for the connection).
 */
export function buildConnectionInitialization(
  sql: string,
  onError: EInitializationErrorMode
): IConnectionInitialization | undefined {
  if (!sql.replace(SQL_COMMENTS, '').trim()) return undefined;

  return { sql, onError };
}
