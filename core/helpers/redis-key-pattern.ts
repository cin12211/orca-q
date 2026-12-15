/**
 * Key pattern helpers shared by the Redis key browser (client) and the
 * paged key listing (server).
 */

export const REDIS_KEY_DELIMITER = ':';

const GLOB_SPECIAL_CHARACTERS = /[*?[\]\\]/g;
const GLOB_WILDCARD_CHARACTERS = /[*?[]/;
const ASCII_LETTER = /^[a-z]$/i;

/** Escapes text so Redis MATCH treats it literally. */
export const escapeRedisGlob = (value: string) =>
  value.replace(GLOB_SPECIAL_CHARACTERS, '\\$&');

/** True when the user typed a Redis glob pattern on purpose. */
export const hasRedisGlobWildcard = (value: string) =>
  GLOB_WILDCARD_CHARACTERS.test(value);

/**
 * Turns the search box text into a SCAN MATCH pattern.
 *
 * - Empty text matches every key.
 * - Text with `*`, `?` or `[` is used as typed, as a Redis glob.
 * - Anything else is a case-insensitive "contains" match: ASCII letters become
 *   `[aA]` classes and every other character is escaped. Redis compares glob
 *   classes byte by byte, so non-ASCII characters stay literal (case-sensitive)
 *   instead of being put in a class that could never match a multi-byte char.
 */
export function buildRedisSearchPattern(search?: string | null): string {
  const text = (search ?? '').trim();

  if (!text) {
    return '*';
  }

  if (hasRedisGlobWildcard(text)) {
    return text;
  }

  let body = '';

  for (const character of text) {
    body += ASCII_LETTER.test(character)
      ? `[${character.toLowerCase()}${character.toUpperCase()}]`
      : escapeRedisGlob(character);
  }

  return `*${body}*`;
}

/** MATCH pattern for every key below a folder prefix ('' = whole keyspace). */
export const buildRedisPrefixPattern = (prefix: string) =>
  prefix ? `${escapeRedisGlob(prefix)}*` : '*';

/** Folder prefix used to list a folder path's children (`a:b` -> `a:b:`). */
export const toRedisFolderPrefix = (
  path: string | null | undefined,
  delimiter = REDIS_KEY_DELIMITER
) => (path === null || path === undefined ? '' : `${path}${delimiter}`);

export interface RedisKeyGroups {
  /** Keys that sit directly in the folder (no further delimiter). */
  directKeys: string[];
  /** Child folder path -> number of keys seen below it. */
  folders: Map<string, number>;
}

/**
 * Splits keys below `prefix` into direct keys and child folders.
 * Folder paths keep empty segments (`a::b` lives in folder `a:`), so a folder
 * path plus the delimiter is always the exact prefix of its keys.
 */
export function groupRedisKeys(
  keys: Iterable<string>,
  prefix: string,
  delimiter = REDIS_KEY_DELIMITER,
  into: RedisKeyGroups = { directKeys: [], folders: new Map() }
): RedisKeyGroups {
  for (const key of keys) {
    if (!key.startsWith(prefix)) {
      continue;
    }

    const rest = key.slice(prefix.length);
    const delimiterIndex = rest.indexOf(delimiter);

    if (delimiterIndex === -1) {
      into.directKeys.push(key);
      continue;
    }

    const folderPath = `${prefix}${rest.slice(0, delimiterIndex)}`;
    into.folders.set(folderPath, (into.folders.get(folderPath) ?? 0) + 1);
  }

  return into;
}
