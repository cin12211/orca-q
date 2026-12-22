/**
 * Text files attached to a chat message travel inside its text, so every
 * agent (API models and local CLIs) reads them the same way and chat memory
 * keeps them. Each file is one block:
 *
 *   <attached-file name="orders.sql">
 *   …the file's text…
 *   </attached-file>
 *
 * The chat shows a block as a file chip; the agent reads the text.
 *
 * A skill the person picked with "/" rides the same way, as
 * `<use-skill name="optimize-query" />`; the server adds its instructions.
 */

export interface ChatTextAttachment {
  name: string;
  content: string;
}

export type ChatTextSegment =
  | { kind: 'text'; text: string }
  | { kind: 'file'; name: string; content: string }
  | { kind: 'skill'; name: string };

/** Files the chat accepts: text by extension, whatever the OS calls them. */
export const CHAT_TEXT_FILE_EXTENSIONS = [
  'txt',
  'md',
  'markdown',
  'sql',
  'csv',
  'tsv',
  'json',
  'jsonl',
  'ndjson',
  'xml',
  'yaml',
  'yml',
  'toml',
  'ini',
  'conf',
  'cfg',
  'env',
  'log',
  'html',
  'htm',
  'css',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'vue',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'kt',
  'cs',
  'php',
  'sh',
  'bash',
  'zsh',
  'ps1',
  'graphql',
  'gql',
  'prisma',
  'proto',
] as const;

/** For a file input: the extensions above, plus any text/* type. */
export const CHAT_TEXT_FILE_ACCEPT = [
  'text/*',
  'application/json',
  'application/xml',
  ...CHAT_TEXT_FILE_EXTENSIONS.map(extension => `.${extension}`),
].join(',');

/** One file: about 50k tokens, enough for a schema dump or a long script. */
export const CHAT_TEXT_FILE_MAX_BYTES = 200 * 1024;
export const CHAT_TEXT_FILE_MAX_COUNT = 5;

const BLOCK =
  /<attached-file name="([^"]*)">\n([\s\S]*?)\n<\/attached-file>|<use-skill name="([a-z0-9-]+)" \/>/g;
const SKILL_BLOCK = /<use-skill name="([a-z0-9-]+)" \/>/g;

const escapeName = (name: string) => name.replace(/["\n\r]/g, '_');

/** The block for one file. */
export function formatChatAttachment(file: ChatTextAttachment): string {
  return `<attached-file name="${escapeName(file.name)}">\n${file.content}\n</attached-file>`;
}

/** The block for a skill picked with "/". */
export function formatChatSkill(name: string): string {
  return `<use-skill name="${name.replace(/[^a-z0-9-]/g, '')}" />`;
}

/** Names of the skills a message's text asks for. */
export function chatSkillNames(text: string): string[] {
  return [...new Set([...text.matchAll(SKILL_BLOCK)].map(match => match[1]!))];
}

/** Splits a message's text into what the person wrote, files and skills. */
export function splitChatAttachments(text: string): ChatTextSegment[] {
  const segments: ChatTextSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(BLOCK)) {
    const before = text.slice(last, match.index).trim();
    if (before) segments.push({ kind: 'text', text: before });
    if (match[3]) {
      segments.push({ kind: 'skill', name: match[3] });
    } else {
      segments.push({
        kind: 'file',
        name: match[1] ?? 'file',
        content: match[2] ?? '',
      });
    }
    last = (match.index ?? 0) + match[0].length;
  }
  const rest = text.slice(last).trim();
  if (rest) segments.push({ kind: 'text', text: rest });
  return segments;
}

/** The person's words alone, e.g. to title a thread. */
export function withoutChatAttachments(text: string): string {
  const words = splitChatAttachments(text)
    .filter(segment => segment.kind === 'text')
    .map(segment => (segment as { text: string }).text)
    .join('\n')
    .trim();
  if (words) return words;
  const segments = splitChatAttachments(text);
  const names = segments
    .filter(segment => segment.kind === 'file')
    .map(segment => (segment as { name: string }).name);
  if (names.length) return `Attached ${names.join(', ')}`;
  const skills = segments
    .filter(segment => segment.kind === 'skill')
    .map(segment => `/${(segment as { name: string }).name}`);
  return skills.length ? `Used ${skills.join(', ')}` : '';
}

/** A NUL byte, or many control characters, means the file is not text. */
export function looksLikeBinaryText(text: string): boolean {
  const sample = text.slice(0, 8000);
  if (sample.includes('\u0000')) return true;
  // eslint-disable-next-line no-control-regex
  const control = sample.match(/[\u0001-\u0008\u000e-\u001f]/g)?.length ?? 0;
  return sample.length > 0 && control / sample.length > 0.1;
}

/** Whether a file name ends with one of the text extensions. */
export function hasTextFileExtension(name: string): boolean {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  return (CHAT_TEXT_FILE_EXTENSIONS as readonly string[]).includes(extension);
}
