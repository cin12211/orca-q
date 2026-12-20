import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AgentExportFileResult } from '~/components/modules/agent/types';
import { resolveAiMemoryPath } from './mastra/memory-path';

const EXPORTS_DIR_NAME = 'orcaq-ai-exports';
const EXPORT_ID = /^[0-9a-f-]{36}$/;

/** Inline content up to this size; larger files are only downloaded. */
export const EXPORT_INLINE_LIMIT_BYTES = 24 * 1024;

function exportsDir(): string {
  return path.join(path.dirname(resolveAiMemoryPath()), EXPORTS_DIR_NAME);
}

/** Keeps a chat export on disk, next to chat memory, so it outlives the turn. */
export async function saveAgentExport(
  file: AgentExportFileResult
): Promise<AgentExportFileResult> {
  if (file.error || !file.content) return file;

  const id = randomUUID();
  const dir = path.join(exportsDir(), id);
  await mkdir(dir, { recursive: true });
  // The name only decides the download name; the folder id finds the file.
  const safeName = path.basename(file.filename).replace(/[^\w.\- ]+/g, '_');
  await writeFile(
    path.join(dir, safeName),
    file.content,
    file.encoding === 'base64' ? 'base64' : 'utf8'
  );
  await writeFile(
    path.join(dir, 'meta.json'),
    JSON.stringify({ filename: safeName, mimeType: file.mimeType })
  );

  const tooLarge = file.fileSize > EXPORT_INLINE_LIMIT_BYTES;
  return {
    ...file,
    content: tooLarge ? '' : file.content,
    downloadPath: `/api/ai/exports/${id}`,
  };
}

export async function readAgentExport(id: string) {
  if (!EXPORT_ID.test(id)) return null;
  const dir = path.join(exportsDir(), id);
  try {
    const meta = JSON.parse(
      await readFile(path.join(dir, 'meta.json'), 'utf8')
    ) as {
      filename: string;
      mimeType: string;
    };
    const files = await readdir(dir);
    if (!files.includes(meta.filename)) return null;
    return { ...meta, data: await readFile(path.join(dir, meta.filename)) };
  } catch {
    return null;
  }
}
