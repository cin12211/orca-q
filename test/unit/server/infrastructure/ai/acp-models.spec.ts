import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { CliAgentEvent } from '~/server/infrastructure/ai/cli-agents';
import { startAcpTurn } from '~/server/infrastructure/ai/cli-agents/acp';
import { probeAcpModels } from '~/server/infrastructure/ai/local-tools/acp-probe';
import { readAcpSessionModels } from '~/server/infrastructure/ai/local-tools/model-catalog';

const dir = mkdtempSync(path.join(tmpdir(), 'orcaq-acp-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A tiny ACP agent: reports a model config option and echoes its state. */
const fakeAgent = path.join(dir, 'fake-acp');
writeFileSync(
  fakeAgent,
  `#!/usr/bin/env node
let model = 'p/default-model';
const argv = process.argv.slice(2).join(' ');
const send = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\\n');
let buf = '';
process.stdin.on('data', c => {
  buf += c;
  let i;
  while ((i = buf.indexOf('\\n')) >= 0) {
    const msg = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (msg.method === 'initialize') send({ id: msg.id, result: { agentCapabilities: {} } });
    if (msg.method === 'session/new') send({ id: msg.id, result: {
      sessionId: 's1',
      configOptions: [{ id: 'model', category: 'model', type: 'select', currentValue: model,
        options: [{ group: 'p', name: 'P', options: [
          { value: 'p/default-model', name: 'P/Default' },
          { value: 'p/other', name: 'P/Other' },
        ] }] }],
    } });
    if (msg.method === 'session/set_config_option') { model = msg.params.value; send({ id: msg.id, result: {} }); }
    if (msg.method === 'session/prompt') {
      send({ method: 'session/update', params: { sessionId: 's1', update: {
        sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: model + '|' + argv } } } });
      send({ id: msg.id, result: { stopReason: 'end_turn' } });
    }
  }
});
`
);
chmodSync(fakeAgent, 0o755);

const runTurn = async (modelId: string, acpModelFlag?: string) => {
  const events: CliAgentEvent[] = [];
  const handle = startAcpTurn(
    {
      binaryPath: fakeAgent,
      prompt: 'hi',
      systemPrompt: 'sys',
      modelId,
      mcpUrl: 'http://127.0.0.1:3000/mcp',
      mcpToken: 't',
      cwd: dir,
      env: process.env,
      acpArgs: ['acp'],
      acpModelFlag,
    },
    event => events.push(event)
  );
  await handle.done;
  return events;
};

describe('ACP models', () => {
  it('reads grouped config options and the older models field', () => {
    expect(
      readAcpSessionModels({
        configOptions: [
          {
            id: 'model',
            category: 'model',
            type: 'select',
            currentValue: 'a',
            options: [{ group: 'g', options: [{ value: 'a', name: 'A' }] }],
          },
        ],
      })
    ).toEqual({
      current: 'a',
      models: [{ id: 'a', label: 'A' }],
      via: 'config',
      configId: 'model',
    });
    expect(
      readAcpSessionModels({
        models: {
          currentModelId: 'b',
          availableModels: [{ modelId: 'b', name: 'B' }],
        },
      })
    ).toEqual({
      current: 'b',
      models: [{ id: 'b', label: 'B' }],
      via: 'models',
    });
    expect(readAcpSessionModels({ sessionId: 'x' })).toBeNull();
  });

  it('lists models from an empty session', async () => {
    const session = await probeAcpModels(fakeAgent, ['acp']);
    expect(session?.models.map(model => model.id)).toEqual([
      'p/default-model',
      'p/other',
    ]);
  });

  it('sets the picked model on the session, not on the command line', async () => {
    const events = await runTurn('p/other');
    expect(events).toContainEqual({ type: 'model', model: 'p/other' });
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'text-delta', delta: 'p/other|acp' })
    );
  });

  it('reports the default model when none is picked', async () => {
    const events = await runTurn('default');
    expect(events).toContainEqual({ type: 'model', model: 'p/default-model' });
  });

  it('uses the command-line flag when the agent has one', async () => {
    const events = await runTurn('p/other', '-m');
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'text-delta',
        delta: 'p/default-model|acp -m p/other',
      })
    );
  });
});
