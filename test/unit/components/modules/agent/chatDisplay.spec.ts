import { describe, expect, it } from 'vitest';
import {
  formatTurnTime,
  formatWorkDuration,
  shortModelName,
  slotAgentMessageParts,
  slotAgentParts,
} from '~/components/modules/agent/utils/chatDisplay';

describe('formatWorkDuration', () => {
  it('reads seconds, minutes and hours', () => {
    expect(formatWorkDuration(200)).toBe('1s');
    expect(formatWorkDuration(31_000)).toBe('31s');
    expect(formatWorkDuration(125_000)).toBe('2m 5s');
    expect(formatWorkDuration(3_780_000)).toBe('1h 3m');
  });
});

describe('shortModelName', () => {
  it('shortens Claude model ids', () => {
    expect(shortModelName('claude-sonnet-5-5')).toBe('Sonnet 5.5');
    expect(shortModelName('claude-opus-4-8-20260101')).toBe('Opus 4.8');
  });

  it('keeps other names', () => {
    expect(shortModelName('gpt-6.2-sol')).toBe('gpt-6.2-sol');
  });
});

describe('formatTurnTime', () => {
  const now = new Date(2026, 11, 19, 18, 0);

  it('says today and yesterday', () => {
    expect(formatTurnTime(new Date(2026, 11, 19, 9, 5), now)).toMatch(
      /^Today /
    );
    expect(formatTurnTime(new Date(2026, 11, 18, 9, 5), now)).toMatch(
      /^Yesterday /
    );
  });

  it('gives the date further back', () => {
    expect(formatTurnTime(new Date(2026, 11, 2, 9, 5), now)).not.toMatch(
      /^(Today|Yesterday)/
    );
  });
});

describe('slotAgentParts', () => {
  it('folds thinking, steps and the text between them', () => {
    expect(
      slotAgentParts([
        { type: 'reasoning' },
        { type: 'text' },
        { type: 'tool-generate_query' },
        { type: 'text' },
      ])
    ).toEqual(['work', 'work', 'work', 'result']);
  });

  it('keeps tool output and approvals in the answer', () => {
    expect(
      slotAgentParts([
        { type: 'tool-list_schemas' },
        { type: 'text' },
        { type: 'tool-render_table', hasRichOutput: true },
        { type: 'tool-run', hasApproval: true },
        { type: 'data-cli-approval' },
      ])
    ).toEqual(['work', 'result', 'result', 'result', 'result']);
  });

  it('hides empty text and other parts', () => {
    expect(
      slotAgentParts([
        { type: 'step-start' },
        { type: 'text', isEmpty: true },
        { type: 'text' },
      ])
    ).toEqual(['hidden', 'hidden', 'result']);
  });
});

describe('slotAgentMessageParts', () => {
  it('treats lookups as steps and tools with a block as output', () => {
    expect(
      slotAgentMessageParts([
        {
          type: 'dynamic-tool',
          toolName: 'mcp__orcaq__describe_table',
          state: 'output-available',
          output: { schema: 'public', table: 'users', columns: [] },
        },
        { type: 'tool-run_query', state: 'input-available' },
        {
          type: 'tool-run_query',
          state: 'output-available',
          output: { columns: ['n'], rows: [{ n: 1 }] },
        },
        { type: 'text', text: '  ' },
        { type: 'text', text: 'Done.' },
      ])
    ).toEqual(['work', 'work', 'result', 'hidden', 'result']);
  });
});
