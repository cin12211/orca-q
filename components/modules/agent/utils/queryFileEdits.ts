/** Pure helpers behind the agent's query file tools. */

/** Replaces the whole SQL, or one exact and unique piece of it. */
export function applyQueryFileEdit(
  contents: string,
  edit: { content?: string; find?: string; replace?: string }
): string {
  if (edit.content !== undefined) return edit.content;
  if (edit.find === undefined) return contents;

  const first = contents.indexOf(edit.find);
  if (!edit.find || first === -1) {
    throw new Error(
      'The text to change was not found. Read the file again and copy it exactly.'
    );
  }
  if (contents.indexOf(edit.find, first + edit.find.length) !== -1) {
    throw new Error(
      'The text to change occurs more than once. Include more of the lines around it.'
    );
  }
  return (
    contents.slice(0, first) +
    (edit.replace ?? '') +
    contents.slice(first + edit.find.length)
  );
}

/** A file name gets `.sql` when it has no extension. */
export function ensureSqlExtension(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('The file needs a name.');
  return /\.[a-z0-9]+$/i.test(trimmed) ? trimmed : `${trimmed}.sql`;
}

/** Variables are a JSON object; stored pretty-printed like the editor. */
export function normalizeVariables(text: string): string {
  if (!text.trim()) return '';
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Variables must be a JSON object.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Variables must be a JSON object.');
  }
  return JSON.stringify(parsed, null, 2);
}
