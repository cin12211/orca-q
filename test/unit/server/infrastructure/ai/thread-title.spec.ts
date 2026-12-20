import { describe, expect, it } from 'vitest';
import { cleanThreadTitle } from '~/server/infrastructure/ai/cli-agents/thread-title';

describe('cleanThreadTitle', () => {
  it('keeps the first line without quotes, label or trailing dot', () => {
    expect(cleanThreadTitle('"Monthly expense totals."\nextra')).toBe(
      'Monthly expense totals'
    );
    expect(cleanThreadTitle('Title: Rename operator user')).toBe(
      'Rename operator user'
    );
  });

  it('shortens long titles and drops empty ones', () => {
    expect(cleanThreadTitle('a'.repeat(80))?.length).toBe(60);
    expect(cleanThreadTitle('   ')).toBeNull();
  });
});
