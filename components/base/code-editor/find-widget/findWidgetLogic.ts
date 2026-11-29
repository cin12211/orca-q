import {
  SearchQuery,
  getSearchQuery,
  setSearchQuery,
} from '@codemirror/search';
import {
  EditorSelection,
  StateEffect,
  StateField,
  type ChangeSpec,
  type EditorState,
  type Text,
} from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';

/** Same cap VS Code uses before it shows "19999+". */
export const MAX_COUNTED_MATCHES = 19999;

export interface FindRange {
  from: number;
  to: number;
}

export interface FindMatch {
  from: number;
  to: number;
  /** Regex groups, only set for regular-expression searches. */
  match?: RegExpExecArray | null;
}

export interface FindOptions {
  search: string;
  replace: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  regexp: boolean;
}

export interface MatchInfo {
  /** 1-based index of the selected match, or 0 when the selection is not on a match. */
  current: number;
  total: number;
  /** True when there are more matches than {@link MAX_COUNTED_MATCHES}. */
  capped: boolean;
}

/* -------------------------------------------------------------------------- */
/* Query helpers                                                              */
/* -------------------------------------------------------------------------- */

export const buildSearchQuery = (options: FindOptions): SearchQuery =>
  new SearchQuery({
    search: options.search,
    replace: options.replace,
    caseSensitive: options.caseSensitive,
    wholeWord: options.wholeWord,
    regexp: options.regexp,
  });

/** Mirrors @codemirror/search: `\n`, `\r`, `\t` and `\\` escapes in non-literal queries. */
export const unquote = (text: string): string =>
  text.replace(/\\([nrt\\])/g, (_, ch: string) =>
    ch === 'n' ? '\n' : ch === 'r' ? '\r' : ch === 't' ? '\t' : '\\'
  );

/** Expands `$&`, `$$` and `$1`… the same way @codemirror/search does for regex queries. */
export const expandReplacement = (
  query: SearchQuery,
  match: FindMatch
): string => {
  const replace = query.literal ? query.replace : unquote(query.replace);

  if (!query.regexp || !match.match) {
    return replace;
  }

  const groups = match.match;

  return replace.replace(/\$([$&]|\d+)/g, (whole, token: string) => {
    if (token === '&') return groups[0] ?? '';
    if (token === '$') return '$';

    for (let length = token.length; length > 0; length--) {
      const index = Number(token.slice(0, length));

      if (index > 0 && index < groups.length) {
        return (groups[index] ?? '') + token.slice(length);
      }
    }

    return whole;
  });
};

/**
 * Keeps the case pattern of the matched text, like VS Code's "Preserve Case":
 * ALL CAPS, all lower case and Capitalized are carried over to the replacement.
 */
export const applyPreserveCase = (
  matched: string,
  replacement: string
): string => {
  if (!matched || !replacement) {
    return replacement;
  }

  const hasLetters = matched.toLowerCase() !== matched.toUpperCase();

  if (!hasLetters) {
    return replacement;
  }

  if (matched === matched.toUpperCase()) {
    return replacement.toUpperCase();
  }

  if (matched === matched.toLowerCase()) {
    return replacement.toLowerCase();
  }

  const first = matched.charAt(0);
  const rest = matched.slice(1);

  if (first === first.toUpperCase() && rest === rest.toLowerCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }

  return replacement;
};

/* -------------------------------------------------------------------------- */
/* Matching                                                                   */
/* -------------------------------------------------------------------------- */

export const collectMatches = (
  doc: EditorState | Text,
  query: SearchQuery,
  range?: FindRange | null,
  limit: number = MAX_COUNTED_MATCHES + 1
): FindMatch[] => {
  if (!query.valid) {
    return [];
  }

  const text = 'doc' in doc ? doc.doc : doc;
  const from = range ? Math.max(0, range.from) : 0;
  const to = range ? Math.min(text.length, range.to) : text.length;
  const cursor = query.getCursor(doc, from, to) as Iterator<FindMatch>;
  const matches: FindMatch[] = [];

  for (let step = cursor.next(); !step.done; step = cursor.next()) {
    // Empty regex matches (e.g. `^`) would make navigation meaningless.
    if (step.value.to <= step.value.from) {
      continue;
    }

    matches.push({
      from: step.value.from,
      to: step.value.to,
      match: step.value.match ?? null,
    });

    if (matches.length >= limit) {
      break;
    }
  }

  return matches;
};

export const getMatchInfo = (
  matches: FindMatch[],
  selection: FindRange
): MatchInfo => {
  const capped = matches.length > MAX_COUNTED_MATCHES;
  const total = capped ? MAX_COUNTED_MATCHES : matches.length;
  const index = matches.findIndex(
    m => m.from === selection.from && m.to === selection.to
  );

  return {
    current: index >= 0 && index < total ? index + 1 : 0,
    total,
    capped,
  };
};

export const formatMatchInfo = (
  info: MatchInfo,
  hasSearch: boolean
): string => {
  // Like VS Code: "No results" shows even before anything is typed; the
  // widget renders it muted until a search actually finds nothing.
  if (!hasSearch || !info.total) {
    return 'No results';
  }

  const total = info.capped ? `${MAX_COUNTED_MATCHES}+` : String(info.total);

  return `${info.current ? info.current : '?'} of ${total}`;
};

/** Next (or previous) match relative to the selection, wrapping around. */
export const pickAdjacentMatch = (
  matches: FindMatch[],
  selection: FindRange,
  reverse: boolean
): FindMatch | null => {
  if (!matches.length) {
    return null;
  }

  if (reverse) {
    for (let i = matches.length - 1; i >= 0; i--) {
      const match = matches[i]!;

      if (match.from < selection.from) {
        return match;
      }
    }

    return matches[matches.length - 1]!;
  }

  return (
    matches.find(m => m.from >= selection.to && m.to > selection.from) ??
    matches[0]!
  );
};

/** First match at or after `position` (wrapping) — used while typing in the find box. */
export const pickMatchFrom = (
  matches: FindMatch[],
  position: number
): FindMatch | null =>
  matches.find(m => m.from >= position) ?? matches[0] ?? null;

/* -------------------------------------------------------------------------- */
/* Find in selection                                                          */
/* -------------------------------------------------------------------------- */

export const setFindRange = StateEffect.define<FindRange | null>({
  map: (value, mapping) =>
    value
      ? {
          from: mapping.mapPos(value.from, -1),
          to: mapping.mapPos(value.to, 1),
        }
      : null,
});

const findRangeMark = Decoration.mark({ class: 'cm-findInSelection' });

export const findRangeField = StateField.define<FindRange | null>({
  create: () => null,
  update(value, tr) {
    let next = value;

    if (next && tr.docChanged) {
      next = {
        from: tr.changes.mapPos(next.from, -1),
        to: tr.changes.mapPos(next.to, 1),
      };
    }

    for (const effect of tr.effects) {
      if (effect.is(setFindRange)) {
        next = effect.value;
      }
    }

    return next;
  },
  provide: field =>
    EditorView.decorations.from(
      field,
      (range): DecorationSet =>
        range && range.to > range.from
          ? Decoration.set([findRangeMark.range(range.from, range.to)])
          : Decoration.none
    ),
});

export const getFindRange = (state: EditorState): FindRange | null =>
  state.field(findRangeField, false) ?? null;

/** Range used when "Find in Selection" is switched on: the selection, or the cursor's line. */
export const resolveSelectionRange = (state: EditorState): FindRange => {
  const main = state.selection.main;

  if (!main.empty) {
    return { from: main.from, to: main.to };
  }

  const line = state.doc.lineAt(main.head);

  return { from: line.from, to: line.to };
};

/* -------------------------------------------------------------------------- */
/* Commands                                                                   */
/* -------------------------------------------------------------------------- */

const selectMatch = (view: EditorView, match: FindMatch) => {
  view.dispatch({
    selection: EditorSelection.single(match.from, match.to),
    effects: EditorView.scrollIntoView(match.from, { y: 'center' }),
    userEvent: 'select.search',
  });
};

const mainSelection = (state: EditorState): FindRange => ({
  from: state.selection.main.from,
  to: state.selection.main.to,
});

export const findAdjacent = (view: EditorView, reverse: boolean): boolean => {
  const query = getSearchQuery(view.state);
  const matches = collectMatches(view.state, query, getFindRange(view.state));
  const target = pickAdjacentMatch(matches, mainSelection(view.state), reverse);

  if (!target) {
    return false;
  }

  selectMatch(view, target);

  return true;
};

export const selectMatchFrom = (
  view: EditorView,
  position: number
): boolean => {
  const query = getSearchQuery(view.state);
  const matches = collectMatches(view.state, query, getFindRange(view.state));
  const target = pickMatchFrom(matches, position);

  if (!target) {
    return false;
  }

  selectMatch(view, target);

  return true;
};

const buildReplacement = (
  state: EditorState,
  query: SearchQuery,
  match: FindMatch,
  preserveCase: boolean
) => {
  const replacement = expandReplacement(query, match);

  return preserveCase
    ? applyPreserveCase(state.sliceDoc(match.from, match.to), replacement)
    : replacement;
};

/** Replaces the selected match (if any) and moves to the next one, like VS Code's "Replace". */
export const replaceCurrent = (
  view: EditorView,
  preserveCase: boolean
): boolean => {
  if (view.state.readOnly) {
    return false;
  }

  const query = getSearchQuery(view.state);
  const range = getFindRange(view.state);
  const matches = collectMatches(view.state, query, range);
  const selection = mainSelection(view.state);
  const current = matches.find(
    m => m.from === selection.from && m.to === selection.to
  );

  if (!current) {
    return findAdjacent(view, false);
  }

  const insert = buildReplacement(view.state, query, current, preserveCase);

  view.dispatch({
    changes: { from: current.from, to: current.to, insert },
    selection: EditorSelection.cursor(current.from + insert.length),
    userEvent: 'input.replace',
  });

  findAdjacent(view, false);

  return true;
};

export const replaceAllMatches = (
  view: EditorView,
  preserveCase: boolean
): number => {
  if (view.state.readOnly) {
    return 0;
  }

  const query = getSearchQuery(view.state);
  const matches = collectMatches(
    view.state,
    query,
    getFindRange(view.state),
    Number.POSITIVE_INFINITY
  );

  if (!matches.length) {
    return 0;
  }

  const changes: ChangeSpec[] = matches.map(match => ({
    from: match.from,
    to: match.to,
    insert: buildReplacement(view.state, query, match, preserveCase),
  }));

  view.dispatch({
    changes,
    userEvent: 'input.replace.all',
  });

  return matches.length;
};

export const selectAllMatches = (view: EditorView): boolean => {
  const query = getSearchQuery(view.state);
  const matches = collectMatches(
    view.state,
    query,
    getFindRange(view.state),
    Number.POSITIVE_INFINITY
  );

  if (!matches.length) {
    return false;
  }

  view.dispatch({
    selection: EditorSelection.create(
      matches.map(m => EditorSelection.range(m.from, m.to))
    ),
    userEvent: 'select.search.matches',
  });
  view.focus();

  return true;
};

export const dispatchQuery = (view: EditorView, options: FindOptions) => {
  const query = buildSearchQuery(options);

  if (!query.eq(getSearchQuery(view.state))) {
    view.dispatch({ effects: setSearchQuery.of(query) });
  }
};

/* -------------------------------------------------------------------------- */
/* Search history (shared by every editor, like VS Code)                       */
/* -------------------------------------------------------------------------- */

export const MAX_FIND_HISTORY = 50;

export class FindHistory {
  private items: string[] = [];
  private cursor = -1;

  get entries(): readonly string[] {
    return this.items;
  }

  add(value: string) {
    if (!value) {
      return;
    }

    this.items = [value, ...this.items.filter(item => item !== value)].slice(
      0,
      MAX_FIND_HISTORY
    );
    this.cursor = -1;
  }

  /** Older entry (ArrowUp). Returns undefined when there is nothing older. */
  previous(): string | undefined {
    if (this.cursor + 1 >= this.items.length) {
      return undefined;
    }

    this.cursor += 1;

    return this.items[this.cursor];
  }

  /** Newer entry (ArrowDown). Returns '' after the newest entry. */
  next(): string | undefined {
    if (this.cursor < 0) {
      return undefined;
    }

    this.cursor -= 1;

    return this.cursor < 0 ? '' : this.items[this.cursor];
  }

  resetCursor() {
    this.cursor = -1;
  }

  clear() {
    this.items = [];
    this.cursor = -1;
  }
}

export const findHistory = new FindHistory();
