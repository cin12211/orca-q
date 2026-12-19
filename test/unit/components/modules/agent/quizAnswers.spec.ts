import { describe, expect, it } from 'vitest';
import { slotAgentMessageParts } from '~/components/modules/agent/utils/chatDisplay';
import {
  formatQuizAnswers,
  isQuizAnswers,
  parseQuizAnswers,
} from '~/components/modules/agent/utils/quizAnswers';

const questions = [
  {
    id: 'range',
    question: 'Which range?',
    type: 'single' as const,
    suggestions: [],
    required: true,
  },
  {
    id: 'metrics',
    question: 'Which metrics?',
    type: 'multiple' as const,
    suggestions: [],
    required: false,
  },
  {
    id: 'note',
    question: 'Anything else?',
    type: 'open' as const,
    suggestions: [],
    required: false,
  },
];

describe('quiz answers', () => {
  it('formats one line per answer and reads them back', () => {
    const text = formatQuizAnswers(questions, {
      range: 'Last 30 days',
      metrics: ['Revenue', 'Orders'],
      note: 'split\nby region',
    });
    expect(isQuizAnswers(text)).toBe(true);
    expect(parseQuizAnswers(text)).toEqual([
      { question: 'Which range?', answer: 'Last 30 days' },
      { question: 'Which metrics?', answer: 'Revenue, Orders' },
      { question: 'Anything else?', answer: 'split by region' },
    ]);
  });

  it('reads the older one-line form', () => {
    expect(parseQuizAnswers('[Quiz answers] lang: Vi | scope: all')).toEqual([
      { question: 'lang', answer: 'Vi' },
      { question: 'scope', answer: 'all' },
    ]);
  });

  it('marks skipped questions and plain text', () => {
    expect(parseQuizAnswers(formatQuizAnswers(questions, {}))).toEqual([]);
    expect(isQuizAnswers('hello')).toBe(false);
  });

  it('shows the CLI clarification card in the answer', () => {
    expect(
      slotAgentMessageParts([
        {
          type: 'dynamic-tool',
          toolName: 'mcp__orcaq__ask_clarification',
          state: 'output-available',
          input: { questions },
          output: { status: 'waiting_for_answers' },
        },
      ])
    ).toEqual(['result']);
  });
});
