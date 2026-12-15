import { SearchQuery } from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import {
  FindHistory,
  MAX_COUNTED_MATCHES,
  MAX_FIND_HISTORY,
  applyPreserveCase,
  collectMatches,
  expandReplacement,
  findRangeField,
  formatMatchInfo,
  getFindRange,
  getMatchInfo,
  pickAdjacentMatch,
  pickMatchFrom,
  resolveSelectionRange,
  setFindRange,
  unquote,
} from '~/components/base/code-editor/find-widget/findWidgetLogic';

const query = (search: string, extra: Partial<SearchQuery> = {}) =>
  new SearchQuery({ search, ...extra });

describe('collectMatches', () => {
  const state = EditorState.create({
    doc: 'select id from users; SELECT name from Users;',
  });

  it('is case-insensitive by default', () => {
    expect(collectMatches(state, query('users'))).toHaveLength(2);
  });

  it('honours match case', () => {
    expect(
      collectMatches(state, query('Users', { caseSensitive: true }))
    ).toEqual([{ from: 39, to: 44, match: null }]);
  });

  it('honours whole word', () => {
    const doc = EditorState.create({ doc: 'user users user_id user' });

    expect(
      collectMatches(doc, query('user', { wholeWord: true }))
    ).toHaveLength(2);
  });

  it('returns regex groups and skips empty matches', () => {
    const matches = collectMatches(
      state,
      query('(\\w+) from', { regexp: true })
    );

    expect(matches.map(m => m.match?.[1])).toEqual(['id', 'name']);
    expect(collectMatches(state, query('^', { regexp: true }))).toEqual([]);
  });

  it('returns nothing for an invalid regex', () => {
    expect(collectMatches(state, query('(', { regexp: true }))).toEqual([]);
  });

  it('only searches inside the given range', () => {
    expect(collectMatches(state, query('from'), { from: 0, to: 20 })).toEqual([
      { from: 10, to: 14, match: null },
    ]);
  });

  it('stops after the limit', () => {
    const doc = EditorState.create({ doc: 'a'.repeat(50) });

    expect(collectMatches(doc, query('a'), null, 10)).toHaveLength(10);
  });
});

describe('match info', () => {
  const matches = [
    { from: 0, to: 3 },
    { from: 10, to: 13 },
    { from: 20, to: 23 },
  ];

  it('reports the selected match', () => {
    expect(getMatchInfo(matches, { from: 10, to: 13 })).toEqual({
      current: 2,
      total: 3,
      capped: false,
    });
  });

  it('reports 0 when the selection is not on a match', () => {
    expect(getMatchInfo(matches, { from: 5, to: 5 }).current).toBe(0);
  });

  it('formats like VS Code', () => {
    expect(formatMatchInfo({ current: 2, total: 3, capped: false }, true)).toBe(
      '2 of 3'
    );
    expect(formatMatchInfo({ current: 0, total: 3, capped: false }, true)).toBe(
      '? of 3'
    );
    expect(formatMatchInfo({ current: 0, total: 0, capped: false }, true)).toBe(
      'No results'
    );
    expect(
      formatMatchInfo({ current: 0, total: 0, capped: false }, false)
    ).toBe('No results');
    expect(
      formatMatchInfo(
        { current: 1, total: MAX_COUNTED_MATCHES, capped: true },
        true
      )
    ).toBe(`1 of ${MAX_COUNTED_MATCHES}+`);
  });

  it('caps the total', () => {
    const many = Array.from({ length: MAX_COUNTED_MATCHES + 1 }, (_, i) => ({
      from: i,
      to: i + 1,
    }));

    expect(getMatchInfo(many, { from: 0, to: 0 })).toMatchObject({
      total: MAX_COUNTED_MATCHES,
      capped: true,
    });
  });
});

describe('navigation', () => {
  const matches = [
    { from: 0, to: 3 },
    { from: 10, to: 13 },
    { from: 20, to: 23 },
  ];

  it('moves forward and wraps', () => {
    expect(pickAdjacentMatch(matches, { from: 0, to: 3 }, false)).toEqual(
      matches[1]
    );
    expect(pickAdjacentMatch(matches, { from: 20, to: 23 }, false)).toEqual(
      matches[0]
    );
    expect(pickAdjacentMatch(matches, { from: 5, to: 5 }, false)).toEqual(
      matches[1]
    );
  });

  it('moves backward and wraps', () => {
    expect(pickAdjacentMatch(matches, { from: 10, to: 13 }, true)).toEqual(
      matches[0]
    );
    expect(pickAdjacentMatch(matches, { from: 0, to: 3 }, true)).toEqual(
      matches[2]
    );
  });

  it('returns null without matches', () => {
    expect(pickAdjacentMatch([], { from: 0, to: 0 }, false)).toBeNull();
    expect(pickMatchFrom([], 0)).toBeNull();
  });

  it('picks the first match from a position while typing', () => {
    expect(pickMatchFrom(matches, 11)).toEqual(matches[2]);
    expect(pickMatchFrom(matches, 30)).toEqual(matches[0]);
  });
});

describe('replacement', () => {
  it('unquotes escapes', () => {
    expect(unquote('a\\nb\\tc\\\\d')).toBe('a\nb\tc\\d');
  });

  it('expands regex groups', () => {
    const q = query('(\\w+)@(\\w+)', {
      regexp: true,
      replace: '$2 at $1 ($&) $$',
    });
    const state = EditorState.create({ doc: 'me@host' });
    const [match] = collectMatches(state, q);

    expect(expandReplacement(q, match!)).toBe('host at me (me@host) $');
  });

  it('leaves $1 alone for plain searches', () => {
    expect(
      expandReplacement(query('x', { replace: '$1' }), { from: 0, to: 1 })
    ).toBe('$1');
  });

  it('preserves case', () => {
    expect(applyPreserveCase('USER', 'account')).toBe('ACCOUNT');
    expect(applyPreserveCase('user', 'Account')).toBe('account');
    expect(applyPreserveCase('User', 'account')).toBe('Account');
    expect(applyPreserveCase('uSeR', 'account')).toBe('account');
    expect(applyPreserveCase('123', 'Account')).toBe('Account');
  });
});

describe('find in selection range', () => {
  it('maps through edits and clears', () => {
    let state = EditorState.create({
      doc: 'abc def ghi',
      extensions: [findRangeField],
    });

    state = state.update({
      effects: setFindRange.of({ from: 4, to: 7 }),
    }).state;
    expect(getFindRange(state)).toEqual({ from: 4, to: 7 });

    state = state.update({ changes: { from: 0, insert: 'xx' } }).state;
    expect(getFindRange(state)).toEqual({ from: 6, to: 9 });

    state = state.update({ effects: setFindRange.of(null) }).state;
    expect(getFindRange(state)).toBeNull();
  });

  it('uses the selection, or the current line when it is empty', () => {
    const selected = EditorState.create({
      doc: 'one\ntwo three\nfour',
      selection: { anchor: 4, head: 7 },
    });

    expect(resolveSelectionRange(selected)).toEqual({ from: 4, to: 7 });

    const cursor = EditorState.create({
      doc: 'one\ntwo three\nfour',
      selection: { anchor: 6 },
    });

    expect(resolveSelectionRange(cursor)).toEqual({ from: 4, to: 13 });
  });
});

describe('FindHistory', () => {
  it('walks entries newest first and dedupes', () => {
    const history = new FindHistory();

    history.add('a');
    history.add('b');
    history.add('a');

    expect(history.entries).toEqual(['a', 'b']);
    expect(history.previous()).toBe('a');
    expect(history.previous()).toBe('b');
    expect(history.previous()).toBeUndefined();
    expect(history.next()).toBe('a');
    expect(history.next()).toBe('');
    expect(history.next()).toBeUndefined();
  });

  it('ignores empty values and keeps a bounded list', () => {
    const history = new FindHistory();

    history.add('');
    expect(history.entries).toEqual([]);

    for (let i = 0; i < MAX_FIND_HISTORY + 5; i++) {
      history.add(String(i));
    }

    expect(history.entries).toHaveLength(MAX_FIND_HISTORY);
  });
});
