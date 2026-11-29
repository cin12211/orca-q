import { NoObjectGeneratedError } from 'ai';
import { describe, expect, it, vi } from 'vitest';
import {
  extractSqlFromText,
  generateSqlObject,
} from '~/server/infrastructure/agent/tools';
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

describe('generateSqlObject', () => {
  it('returns the structured output when the model follows the schema', async () => {
    const generate = vi.fn(async () => ({
      output: { sql: 'SELECT 1', isMutation: false, explanation: 'one' },
    }));
    await expect(
      generateSqlObject(
        { model: 'x', prompt: 'p', output: {} } as never,
        generate as never
      )
    ).resolves.toEqual({
      sql: 'SELECT 1',
      isMutation: false,
      explanation: 'one',
    });
  });

  it('falls back to plain SQL text from servers without JSON-schema output', async () => {
    const generate = vi.fn(async () => {
      throw new NoObjectGeneratedError({
        message: 'No object generated',
        text: '```sql\nDELETE FROM rental\n```',
        response: { id: 'r', timestamp: new Date(), modelId: 'm' },
        usage: {} as never,
        finishReason: 'stop',
      });
    });

    await expect(
      generateSqlObject(
        { model: 'x', prompt: 'p', output: {} } as never,
        generate as never
      )
    ).resolves.toEqual({
      sql: 'DELETE FROM rental',
      isMutation: true,
      explanation: '',
    });
  });

  it('rethrows other errors', async () => {
    const generate = vi.fn(async () => {
      throw new Error('401');
    });
    await expect(
      generateSqlObject(
        { model: 'x', prompt: 'p', output: {} } as never,
        generate as never
      )
    ).rejects.toThrow('401');
  });

  it('extracts SQL from fenced or bare text', () => {
    expect(extractSqlFromText('```sql\nSELECT 2;\n```')).toBe('SELECT 2;');
    expect(extractSqlFromText('  SELECT 3  ')).toBe('SELECT 3');
  });
});
