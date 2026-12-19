import { describe, expect, it, vi } from 'vitest';
import { stripUnsupportedChunkFields } from '~/server/infrastructure/ai/mastra';

async function run<T>(chunks: T[]): Promise<T[]> {
  const out: T[] = [];
  const stream = new ReadableStream<T>({
    start(controller) {
      chunks.forEach(chunk => controller.enqueue(chunk));
      controller.close();
    },
  }).pipeThrough(stripUnsupportedChunkFields<T>());
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.push(value);
  }
  return out;
}

describe('stripUnsupportedChunkFields', () => {
  it('drops providerMetadata from tool output chunks only', async () => {
    const result = await run<Record<string, unknown>>([
      {
        type: 'tool-output-available',
        toolCallId: 't',
        output: { rows: [] },
        providerMetadata: { mastra: { modelOutput: {} } },
      },
      { type: 'text-delta', id: 'a', delta: 'x', providerMetadata: { p: 1 } },
    ]);

    expect(result[0]).toEqual({
      type: 'tool-output-available',
      toolCallId: 't',
      output: { rows: [] },
    });
    expect(result[1]).toHaveProperty('providerMetadata');
  });
});
