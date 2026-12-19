/**
 * Adds SQL to the end of a file's text, one blank line after what is there,
 * and returns the range of the added SQL so the editor can select it.
 */
export const appendSqlToContents = (contents: string, sql: string) => {
  const head = contents.trimEnd();
  const added = sql.trim();
  const prefix = head ? `${head}\n\n` : '';

  return {
    contents: `${prefix}${added}\n`,
    selection: { from: prefix.length, to: prefix.length + added.length },
  };
};
