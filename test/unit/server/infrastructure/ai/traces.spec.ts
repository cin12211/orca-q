import { simulateReadableStream } from 'ai';
import { MockLanguageModelV3 } from 'ai/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AI_MEMORY_PATH_ENV,
  DB_AGENT_ID,
  clearAiTraces,
  createRunContext,
  getAiTraceDetail,
  getMastra,
  listAiTraces,
  pruneAiTraces,
  sumTraceUsage,
  type AiTraceSpan,
} from '~/server/infrastructure/ai/mastra';

function mockModel(reply: string, fail = false) {
  return new MockLanguageModelV3({
    doStream: async () => {
      if (fail) throw new Error('Provider said no');
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: 'text-start', id: 't' },
            { type: 'text-delta', id: 't', delta: reply },
            { type: 'text-end', id: 't' },
            {
              type: 'finish',
              finishReason: { unified: 'stop', raw: 'stop' },
              usage: {
                inputTokens: { total: 12, noCache: 12 },
                outputTokens: { total: 3, text: 3 },
              },
            },
          ] as never,
        }),
      };
    },
  });
}

async function runAgent(threadId: string, resourceId: string, fail = false) {
  const agent = getMastra().getAgent(DB_AGENT_ID);
  const stream = await agent.stream('How many users?', {
    memory: { thread: threadId, resource: resourceId },
    requestContext: createRunContext({
      model: mockModel('42 users', fail) as never,
      tools: {},
      instructions: 'You answer database questions.',
    }),
  });
  await stream.text.catch(() => '');
}

/** Spans are exported in batches: wait until the run shows up. */
async function waitForTraces(threadId: string, count: number) {
  for (let i = 0; i < 150; i++) {
    const result = await listAiTraces({ threadId });
    if (result.traces.length >= count && result.traces[0]?.endedAt) {
      return result;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return listAiTraces({ threadId });
}

describe('sumTraceUsage', () => {
  it('adds the tokens of every model call', () => {
    const spans = [
      {
        type: 'model_generation',
        attributes: { usage: { inputTokens: 10, outputTokens: 2 } },
      },
      {
        type: 'model_generation',
        attributes: { usage: { inputTokens: 5, outputTokens: 1 } },
      },
      { type: 'tool_call', attributes: { usage: { inputTokens: 99 } } },
      { type: 'model_generation', attributes: {} },
    ] as unknown as AiTraceSpan[];

    expect(sumTraceUsage(spans)).toEqual({ inputTokens: 15, outputTokens: 3 });
  });
});

describe('agent traces (Mastra observability, LibSQL)', () => {
  let dir = '';
  let saved: string | undefined;

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'orcaq-traces-'));
    saved = process.env[AI_MEMORY_PATH_ENV];
    process.env[AI_MEMORY_PATH_ENV] = path.join(dir, 'memory.db');
  });

  afterAll(() => {
    if (saved === undefined) delete process.env[AI_MEMORY_PATH_ENV];
    else process.env[AI_MEMORY_PATH_ENV] = saved;
    rmSync(dir, { recursive: true, force: true });
  });

  it('opens on a fresh file before any chat', async () => {
    expect(await listAiTraces()).toMatchObject({ traces: [], total: 0 });
    expect(await getAiTraceDetail('missing')).toBeNull();
  });

  it('records each chat turn with its steps, tokens and thread', async () => {
    await runAgent('trace-thread', 'ws-traces');

    const { traces, total } = await waitForTraces('trace-thread', 1);
    expect(total).toBe(1);
    expect(traces[0]).toMatchObject({
      status: 'success',
      threadId: 'trace-thread',
      resourceId: 'ws-traces',
      inputPreview: 'How many users?',
    });
    expect(traces[0].durationMs).toBeGreaterThanOrEqual(0);

    const detail = await getAiTraceDetail(traces[0].traceId);
    expect(detail?.usage).toEqual({ inputTokens: 12, outputTokens: 3 });
    const types = detail?.spans.map(span => span.type) ?? [];
    expect(types).toContain('agent_run');
    expect(types).toContain('model_generation');
    // Streamed chunks are not stored.
    expect(types).not.toContain('model_chunk');
  }, 20_000);

  it('filters by thread and by failed runs, and clears every trace', async () => {
    await runAgent('trace-failing', 'ws-traces', true);
    await waitForTraces('trace-failing', 1);

    const failed = await listAiTraces({ errorsOnly: true });
    expect(failed.traces.map(t => t.threadId)).toEqual(['trace-failing']);
    expect(failed.traces[0].status).toBe('error');

    const all = await listAiTraces({ resourceId: 'ws-traces' });
    expect(all.total).toBe(2);
    expect((await listAiTraces({ resourceId: 'other-ws' })).total).toBe(0);

    await expect(pruneAiTraces(true)).resolves.toBeUndefined();
    // Runs from today are inside the 7-day window.
    expect((await listAiTraces()).total).toBe(2);

    await clearAiTraces();
    expect((await listAiTraces()).total).toBe(0);
    expect(await getAiTraceDetail(all.traces[0].traceId)).toBeNull();
  }, 20_000);
});
