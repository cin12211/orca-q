import type { QuizQuestion } from '../types';

/** The answers to a clarification card, sent as the next user message. */

export const QUIZ_ANSWERS_PREFIX = '[Quiz answers]';

/** Clarification tools: the MCP one, and the API agent's earlier one. */
export const CLARIFICATION_TOOLS = new Set([
  'ask_clarification',
  'askClarification',
]);

export interface QuizAnswerLine {
  question: string;
  answer: string;
}

export const isQuizAnswers = (text: string) =>
  text.trimStart().startsWith(QUIZ_ANSWERS_PREFIX);

/** `[Quiz answers]` then one `- question: answer` line per answer. */
export function formatQuizAnswers(
  questions: QuizQuestion[],
  answers: Record<string, string | string[]>
): string {
  const lines = questions.flatMap(question => {
    const answer = answers[question.id];
    const text = Array.isArray(answer) ? answer.join(', ') : answer?.trim();
    // One line per answer, so a newline in free text must not split it.
    return text
      ? [`- ${question.question}: ${text.replace(/\s*\n\s*/g, ' ')}`]
      : [];
  });
  return [
    QUIZ_ANSWERS_PREFIX,
    ...(lines.length ? lines : ['- (skipped)']),
  ].join('\n');
}

/** Reads the answers back; also the older one-line `id: value | …` form. */
export function parseQuizAnswers(text: string): QuizAnswerLine[] {
  if (!isQuizAnswers(text)) return [];
  const body = text.trimStart().slice(QUIZ_ANSWERS_PREFIX.length).trim();
  const lines =
    body.includes('\n') || body.startsWith('- ')
      ? body.split('\n').map(line => line.replace(/^-\s*/, '').trim())
      : body.split(' | ').map(line => line.trim());
  return lines
    .filter(line => line && line !== '(skipped)')
    .map(line => {
      const at = line.indexOf(': ');
      return at === -1
        ? { question: '', answer: line }
        : { question: line.slice(0, at), answer: line.slice(at + 2) };
    });
}
