import { h, markRaw, reactive, render, type AppContext } from 'vue';
import {
  closeSearchPanel,
  getSearchQuery,
  openSearchPanel,
  search,
  searchPanelOpen,
  setSearchQuery,
  type SearchQuery,
} from '@codemirror/search';
import { Prec, type EditorState, type Extension } from '@codemirror/state';
import {
  keymap,
  runScopeHandlers,
  type EditorView,
  type Panel,
  type ViewUpdate,
} from '@codemirror/view';
import FindWidget from './FindWidget.vue';
import {
  collectMatches,
  dispatchQuery,
  findAdjacent,
  findHistory,
  findRangeField,
  formatMatchInfo,
  getFindRange,
  getMatchInfo,
  replaceAllMatches,
  replaceCurrent,
  resolveSelectionRange,
  selectAllMatches,
  selectMatchFrom,
  setFindRange,
  type FindMatch,
  type FindOptions,
} from './findWidgetLogic';

export type FindToggle =
  | 'caseSensitive'
  | 'wholeWord'
  | 'regexp'
  | 'preserveCase'
  | 'inSelection';

export interface FindWidgetState extends FindOptions {
  preserveCase: boolean;
  inSelection: boolean;
  replaceOpen: boolean;
  readOnly: boolean;
  invalid: boolean;
  matchLabel: string;
  hasMatches: boolean;
  /** Width in px set by dragging the left edge; null = default width. */
  width: number | null;
}

/**
 * Bridge between the CodeMirror search state and the Vue widget. The widget
 * only reads `state` and calls these methods; every search keeps using the
 * @codemirror/search query so match highlighting stays the built-in one.
 */
export class FindWidgetController {
  readonly state: FindWidgetState;
  private matchesCache: {
    doc: EditorState['doc'];
    query: SearchQuery;
    range: ReturnType<typeof getFindRange>;
    matches: FindMatch[];
  } | null = null;
  /** Where the cursor was when the user started typing; typing jumps to the first match from here. */
  private typingAnchor: number | null = null;

  constructor(readonly view: EditorView) {
    const query = getSearchQuery(view.state);

    this.state = reactive<FindWidgetState>({
      search: query.search,
      replace: query.replace,
      caseSensitive: query.caseSensitive,
      wholeWord: query.wholeWord,
      regexp: query.regexp,
      preserveCase: false,
      inSelection: !!getFindRange(view.state),
      replaceOpen: false,
      readOnly: view.state.readOnly,
      invalid: false,
      matchLabel: '',
      hasMatches: false,
      width: null,
    });
    this.refresh(view.state);
  }

  private get options(): FindOptions {
    const { search, replace, caseSensitive, wholeWord, regexp } = this.state;

    return { search, replace, caseSensitive, wholeWord, regexp };
  }

  private getMatches(state: EditorState): FindMatch[] {
    const query = getSearchQuery(state);
    const range = getFindRange(state);
    const cache = this.matchesCache;

    if (
      cache &&
      cache.doc === state.doc &&
      cache.query.eq(query) &&
      cache.range?.from === range?.from &&
      cache.range?.to === range?.to
    ) {
      return cache.matches;
    }

    const matches = collectMatches(state, query, range);

    this.matchesCache = { doc: state.doc, query, range, matches };

    return matches;
  }

  refresh(state: EditorState) {
    const query = getSearchQuery(state);
    const hasSearch = !!query.search;
    const matches = this.getMatches(state);
    const main = state.selection.main;
    const info = getMatchInfo(matches, { from: main.from, to: main.to });

    this.state.invalid = hasSearch && !query.valid;
    this.state.hasMatches = info.total > 0;
    this.state.matchLabel = formatMatchInfo(info, hasSearch);
    this.state.readOnly = state.readOnly;
  }

  syncFromQuery(query: SearchQuery) {
    this.state.search = query.search;
    this.state.replace = query.replace;
    this.state.caseSensitive = query.caseSensitive;
    this.state.wholeWord = query.wholeWord;
    this.state.regexp = query.regexp;
  }

  setSearch(value: string) {
    if (this.typingAnchor === null) {
      this.typingAnchor = this.view.state.selection.main.from;
    }

    this.state.search = value;
    findHistory.resetCursor();
    dispatchQuery(this.view, this.options);

    if (value) {
      selectMatchFrom(this.view, this.typingAnchor);
    }
  }

  setReplace(value: string) {
    this.state.replace = value;
    dispatchQuery(this.view, this.options);
  }

  toggle(option: FindToggle) {
    if (option === 'inSelection') {
      const next = !this.state.inSelection;

      this.state.inSelection = next;
      this.view.dispatch({
        effects: setFindRange.of(
          next ? resolveSelectionRange(this.view.state) : null
        ),
      });

      return;
    }

    if (option === 'preserveCase') {
      this.state.preserveCase = !this.state.preserveCase;

      return;
    }

    this.state[option] = !this.state[option];
    dispatchQuery(this.view, this.options);
  }

  toggleReplace(force?: boolean) {
    this.state.replaceOpen = force ?? !this.state.replaceOpen;
  }

  setWidth(width: number | null) {
    this.state.width = width;
  }

  private commitHistory() {
    this.typingAnchor = null;
    findHistory.add(this.state.search);
  }

  findNext() {
    this.commitHistory();
    findAdjacent(this.view, false);
  }

  findPrevious() {
    this.commitHistory();
    findAdjacent(this.view, true);
  }

  replace() {
    this.commitHistory();
    replaceCurrent(this.view, this.state.preserveCase);
  }

  replaceAll() {
    this.commitHistory();
    replaceAllMatches(this.view, this.state.preserveCase);
  }

  selectAll() {
    this.commitHistory();
    selectAllMatches(this.view);
  }

  historyPrevious() {
    const value = findHistory.previous();

    if (value !== undefined) {
      this.applyHistoryValue(value);
    }
  }

  historyNext() {
    const value = findHistory.next();

    if (value !== undefined) {
      this.applyHistoryValue(value);
    }
  }

  private applyHistoryValue(value: string) {
    this.state.search = value;
    dispatchQuery(this.view, this.options);
  }

  close() {
    this.typingAnchor = null;
    closeSearchPanel(this.view);
    this.view.focus();
  }

  /** Lets the editor-wide search keymap (Escape, Mod-f, F3…) work from inside the widget. */
  runScopeKeys(event: KeyboardEvent): boolean {
    return runScopeHandlers(this.view, event, 'search-panel');
  }
}

const controllers = new WeakMap<EditorView, FindWidgetController>();

export const getFindWidgetController = (view: EditorView) =>
  controllers.get(view);

class FindWidgetPanel implements Panel {
  readonly dom: HTMLElement;
  readonly top = true;
  private readonly controller: FindWidgetController;

  constructor(
    private readonly view: EditorView,
    private readonly appContext: AppContext | null
  ) {
    this.dom = document.createElement('div');
    this.dom.className = 'cm-find-widget-host';
    this.controller = new FindWidgetController(view);
    controllers.set(view, this.controller);
  }

  mount() {
    const vnode = h(FindWidget, { controller: markRaw(this.controller) });

    if (this.appContext) {
      vnode.appContext = this.appContext;
    }

    render(vnode, this.dom);
    this.focusSearchInput();
  }

  private focusSearchInput() {
    const input = this.dom.querySelector<HTMLInputElement>('[main-field]');

    input?.focus();
    input?.select();
  }

  update(update: ViewUpdate) {
    for (const tr of update.transactions) {
      for (const effect of tr.effects) {
        if (effect.is(setSearchQuery)) {
          this.controller.syncFromQuery(effect.value);
        }

        if (effect.is(setFindRange)) {
          this.controller.state.inSelection = !!effect.value;
        }
      }
    }

    this.controller.refresh(update.state);
  }

  destroy() {
    render(null, this.dom);

    if (controllers.get(this.view) === this.controller) {
      controllers.delete(this.view);
    }

    // Find in selection does not outlive the widget, like VS Code.
    if (getFindRange(this.view.state)) {
      queueMicrotask(() => {
        if (getFindRange(this.view.state)) {
          this.view.dispatch({ effects: setFindRange.of(null) });
        }
      });
    }
  }
}

const runWhenOpen =
  (command: (controller: FindWidgetController) => void) =>
  (view: EditorView): boolean => {
    const controller = getFindWidgetController(view);

    if (!controller || !searchPanelOpen(view.state)) {
      return false;
    }

    command(controller);

    return true;
  };

/** Cmd+Alt+F (Ctrl+H on Windows/Linux in VS Code) — open the widget with Replace expanded. */
export const openFindReplace = (view: EditorView): boolean => {
  openSearchPanel(view);

  const controller = getFindWidgetController(view);

  if (controller && !view.state.readOnly) {
    controller.toggleReplace(true);
  }

  return true;
};

const findWidgetKeymap = Prec.high(
  keymap.of([
    {
      key: 'F3',
      run: runWhenOpen(c => c.findNext()),
      shift: runWhenOpen(c => c.findPrevious()),
      scope: 'editor search-panel',
      preventDefault: true,
    },
    {
      key: 'Mod-g',
      run: runWhenOpen(c => c.findNext()),
      shift: runWhenOpen(c => c.findPrevious()),
      scope: 'editor search-panel',
      preventDefault: true,
    },
    {
      mac: 'Mod-Alt-f',
      key: 'Ctrl-h',
      run: openFindReplace,
      scope: 'editor search-panel',
      preventDefault: true,
    },
  ])
);

/** Drop-in replacement for `search({ top: true })` that renders the VS Code style widget. */
export const findWidget = (appContext: AppContext | null = null): Extension => [
  search({
    top: true,
    createPanel: view => new FindWidgetPanel(view, appContext),
  }),
  findRangeField,
  findWidgetKeymap,
];
