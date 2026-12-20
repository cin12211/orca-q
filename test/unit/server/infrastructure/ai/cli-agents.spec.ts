import { describe, expect, it, vi } from 'vitest';
import { McpConnectionAccess } from '~/core/persist/normalize';
import type { Connection } from '~/core/types/entities/connection.entity';
import {
  answerPendingApproval,
  buildClaudeArgs,
  buildCodexArgs,
  createAcpUpdateMapper,
  createClaudeEventMapper,
  createCliStreamBridge,
  createCodexEventMapper,
  createPendingApproval,
  pickAllowOption,
  type CliAgentEvent,
  type CliTurnInput,
} from '~/server/infrastructure/ai/cli-agents';
import {
  createChatGrantSource,
  findMcpChatGrant,
  issueMcpChatGrant,
} from '~/server/infrastructure/mcp';

const input: CliTurnInput = {
  binaryPath: '/bin/agent',
  prompt: 'hi',
  systemPrompt: 'sys',
  modelId: 'default',
  mcpUrl: 'http://127.0.0.1:3000/mcp',
  mcpToken: 'secret-token',
  cwd: '/tmp/x',
  env: {},
};

const collect = () => {
  const events: CliAgentEvent[] = [];
  return { events, emit: (event: CliAgentEvent) => events.push(event) };
};

describe('Claude Code driver', () => {
  it('builds args without built-in tools and without the token', () => {
    const args = buildClaudeArgs(
      { ...input, modelId: 'sonnet', sessionId: 's1' },
      '/tmp/mcp.json'
    );
    expect(args).toEqual(
      expect.arrayContaining(['--tools', '', '--strict-mcp-config'])
    );
    expect(args.join(' ')).toContain('--model sonnet');
    expect(args.join(' ')).toContain('--resume s1');
    expect(args.join(' ')).not.toContain('secret-token');
  });

  it('reports the real model from the init frame', () => {
    const { events, emit } = collect();
    const map = createClaudeEventMapper(emit);
    map({
      type: 'system',
      subtype: 'init',
      session_id: 'sess-1',
      model: 'claude-sonnet-x-y',
    });
    expect(events).toContainEqual({
      type: 'model',
      model: 'claude-sonnet-x-y',
    });
  });

  it('maps stream-json frames (captured from Claude Code 2.1.332)', () => {
    const { events, emit } = collect();
    const map = createClaudeEventMapper(emit);

    map({ type: 'system', subtype: 'init', session_id: 'sess-1' });
    map({
      type: 'stream_event',
      event: { type: 'message_start', message: { id: 'msg1' } },
    });
    map({
      type: 'stream_event',
      event: {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'text_delta', text: 'pong' },
      },
    });
    map({
      type: 'assistant',
      message: {
        content: [
          {
            type: 'tool_use',
            id: 'tu1',
            name: 'mcp__orcaq__run_query',
            input: { sql: 'select 1' },
          },
        ],
      },
    });
    map({
      type: 'user',
      message: {
        content: [
          {
            type: 'tool_result',
            tool_use_id: 'tu1',
            content: [{ type: 'text', text: '{"rows":[[1]]}' }],
          },
        ],
      },
    });
    map({
      type: 'result',
      subtype: 'success',
      is_error: false,
      session_id: 'sess-1',
    });

    expect(events).toEqual([
      { type: 'session', sessionId: 'sess-1' },
      { type: 'text-delta', id: 'msg1-0', delta: 'pong' },
      {
        type: 'tool-start',
        toolCallId: 'tu1',
        toolName: 'run_query',
        input: { sql: 'select 1' },
      },
      {
        type: 'tool-end',
        toolCallId: 'tu1',
        output: { rows: [[1]] },
        isError: false,
      },
      { type: 'session', sessionId: 'sess-1' },
    ]);
  });
});

describe('Codex driver', () => {
  it('passes the MCP token by env name only', () => {
    const args = buildCodexArgs({ ...input, sessionId: 'thread-1' });
    const joined = args.join(' ');
    expect(joined).toContain(
      'mcp_servers.orcaq.url="http://127.0.0.1:3000/mcp"'
    );
    expect(joined).toContain('bearer_token_env_var="ORCAQ_MCP_TOKEN"');
    expect(joined).toContain('--sandbox read-only');
    expect(joined).toContain('resume thread-1 -');
    expect(joined).not.toContain('secret-token');
  });

  it('maps exec --json events (captured from codex-cli 0.172.0)', () => {
    const { events, emit } = collect();
    const map = createCodexEventMapper(emit);

    map({ type: 'thread.started', thread_id: 't-1' });
    map({
      type: 'item.completed',
      item: { id: 'item_0', type: 'error', message: 'config warning' },
    });
    map({
      type: 'item.started',
      item: {
        id: 'item_1',
        type: 'mcp_tool_call',
        server: 'orcaq',
        tool: 'list_tables',
        arguments: { connectionId: 'c' },
      },
    });
    map({
      type: 'item.completed',
      item: {
        id: 'item_1',
        type: 'mcp_tool_call',
        tool: 'list_tables',
        status: 'completed',
        result: { content: [{ type: 'text', text: '["users"]' }] },
      },
    });
    map({
      type: 'item.completed',
      item: { id: 'item_4', type: 'agent_message', text: 'pong' },
    });
    map({ type: 'turn.failed', error: { message: 'quota' } });

    expect(events).toEqual([
      { type: 'session', sessionId: 't-1' },
      {
        type: 'tool-start',
        toolCallId: 'item_1',
        toolName: 'list_tables',
        input: { connectionId: 'c' },
      },
      {
        type: 'tool-end',
        toolCallId: 'item_1',
        output: ['users'],
        isError: false,
      },
      { type: 'text-delta', id: 'item_4', delta: 'pong' },
      { type: 'error', message: 'quota' },
    ]);
  });
});

describe('ACP driver', () => {
  it('maps session updates', () => {
    const { events, emit } = collect();
    const map = createAcpUpdateMapper(emit);

    map({
      sessionUpdate: 'agent_thought_chunk',
      content: { type: 'text', text: 'hmm' },
    });
    map({
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: 'Hel' },
    });
    map({
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: 'lo' },
    });
    map({
      sessionUpdate: 'tool_call',
      toolCallId: 'x',
      title: 'orcaq.describe_table',
      status: 'pending',
      rawInput: { table: 'users' },
    });
    map({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'x',
      status: 'completed',
      rawOutput: { ok: 1 },
    });

    expect(events).toEqual([
      { type: 'reasoning-delta', id: 'r1', delta: 'hmm' },
      { type: 'text-delta', id: 't1', delta: 'Hel' },
      { type: 'text-delta', id: 't1', delta: 'lo' },
      {
        type: 'tool-start',
        toolCallId: 'x',
        toolName: 'describe_table',
        input: { table: 'users' },
      },
      { type: 'tool-end', toolCallId: 'x', output: { ok: 1 }, isError: false },
    ]);
  });

  it('allows a single call', () => {
    expect(
      pickAllowOption([
        { optionId: 'r', kind: 'reject_once' },
        { optionId: 'a', kind: 'allow_once' },
      ])
    ).toBe('a');
    expect(
      pickAllowOption([{ optionId: 'r', kind: 'reject_once' }])
    ).toBeNull();
  });
});

describe('stream bridge', () => {
  it('writes UI chunks and collects memory parts', () => {
    const writes: Array<Record<string, unknown>> = [];
    const bridge = createCliStreamBridge({
      write: (chunk: Record<string, unknown>) => writes.push(chunk),
    } as never);

    bridge.handle({ type: 'text-delta', id: 'a', delta: 'Hi ' });
    bridge.handle({ type: 'text-delta', id: 'a', delta: 'there' });
    bridge.handle({
      type: 'tool-start',
      toolCallId: 't',
      toolName: 'run_query',
      input: { sql: 'x' },
    });
    bridge.handle({
      type: 'tool-end',
      toolCallId: 't',
      output: 'boom',
      isError: true,
    });
    bridge.closeBlocks();

    expect(writes.map(chunk => chunk.type)).toEqual([
      'text-start',
      'text-delta',
      'text-delta',
      'text-end',
      'tool-input-available',
      'tool-output-error',
    ]);
    expect(bridge.parts[0]).toEqual({ type: 'text', text: 'Hi there' });
    expect(bridge.parts[1]).toMatchObject({
      type: 'tool-invocation',
      toolInvocation: {
        state: 'result',
        toolName: 'run_query',
        result: 'boom',
      },
    });
  });
});

describe('approvals', () => {
  it('resolves once with the user answer', async () => {
    const approval = createPendingApproval();
    expect(answerPendingApproval(approval.id, true)).toBe(true);
    await expect(approval.result).resolves.toBe(true);
    expect(answerPendingApproval(approval.id, false)).toBe(false);
  });

  it('cancel counts as declined', async () => {
    const approval = createPendingApproval();
    approval.cancel();
    await expect(approval.result).resolves.toBe(false);
  });
});

describe('MCP chat grants', () => {
  const connection = {
    id: 'c1',
    name: 'Local PG',
    type: 'postgres',
  } as Connection;

  it('issues a scoped, revocable token', async () => {
    const approveWrite = vi.fn(async () => true);
    const { token, revoke } = issueMcpChatGrant({ connection, approveWrite });

    const grant = findMcpChatGrant(token);
    expect(grant?.connection.id).toBe('c1');

    const source = createChatGrantSource(grant!);
    expect(await source.list()).toEqual([
      { connection, access: McpConnectionAccess.Write },
    ]);
    await expect(source.get('other')).rejects.toThrow(
      'can only use connection'
    );
    expect(source.approveWrite).toBe(approveWrite);

    revoke();
    expect(findMcpChatGrant(token)).toBeNull();
    expect(findMcpChatGrant('nope')).toBeNull();
  });

  it('expires', () => {
    const { token } = issueMcpChatGrant({
      connection,
      approveWrite: async () => true,
      ttlMs: -1,
    });
    expect(findMcpChatGrant(token)).toBeNull();
  });
});
