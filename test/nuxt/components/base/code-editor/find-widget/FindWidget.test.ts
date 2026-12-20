import { mountSuspended } from '@nuxt/test-utils/runtime';
import {
  defineComponent,
  getCurrentInstance,
  h,
  nextTick,
  onMounted,
  ref,
} from 'vue';
import { closeSearchPanel, openSearchPanel } from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it } from 'vitest';
import {
  findHistory,
  findWidget,
} from '~/components/base/code-editor/find-widget';

let view: EditorView | null = null;

const EditorHost = defineComponent({
  props: {
    doc: { type: String, required: true },
    readOnly: { type: Boolean, default: false },
  },
  setup(props) {
    const el = ref<HTMLElement>();
    const appContext = getCurrentInstance()?.appContext ?? null;

    onMounted(() => {
      view = new EditorView({
        state: EditorState.create({
          doc: props.doc,
          extensions: [
            findWidget(appContext),
            EditorState.readOnly.of(props.readOnly),
          ],
        }),
        parent: el.value!,
      });
    });

    return () => h('div', { ref: el });
  },
});

const mountEditor = async (doc: string, readOnly = false) => {
  const wrapper = await mountSuspended(EditorHost, {
    props: { doc, readOnly },
    attachTo: document.body,
  });

  openSearchPanel(view!);
  await nextTick();

  return wrapper;
};

const q = (testId: string) =>
  view!.dom.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

const typeSearch = async (value: string) => {
  const input = q('find-widget-search') as HTMLInputElement;

  input.value = value;
  input.dispatchEvent(new Event('input'));
  await nextTick();
};

const press = async (
  target: HTMLElement,
  key: string,
  init: KeyboardEventInit = {}
) => {
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    })
  );
  await nextTick();
};

const selected = () => {
  const { from, to } = view!.state.selection.main;

  return view!.state.sliceDoc(from, to);
};

afterEach(() => {
  view?.destroy();
  view = null;
  findHistory.clear();
  document.body.innerHTML = '';
});

describe('FindWidget', () => {
  it('renders the VS Code style widget instead of the built-in panel', async () => {
    await mountEditor('select 1');

    expect(view!.dom.querySelector('.cm-find-widget')).not.toBeNull();
    expect(view!.dom.querySelector('.cm-search')).toBeNull();
    expect(document.activeElement).toBe(q('find-widget-search'));
  });

  it('selects the first match while typing and shows the count', async () => {
    await mountEditor('user users user');
    await typeSearch('user');

    expect(view!.state.selection.main.from).toBe(0);
    expect(q('find-widget-count')?.textContent?.trim()).toBe('1 of 3');

    await press(q('find-widget-search')!, 'Enter');
    expect(view!.state.selection.main.from).toBe(5);
    expect(q('find-widget-count')?.textContent?.trim()).toBe('2 of 3');

    await press(q('find-widget-search')!, 'Enter', { shiftKey: true });
    expect(view!.state.selection.main.from).toBe(0);
  });

  it('shows No results and disables navigation', async () => {
    await mountEditor('select 1');
    await typeSearch('nothing');

    expect(q('find-widget-count')?.textContent?.trim()).toBe('No results');
    expect((q('find-widget-next') as HTMLButtonElement).disabled).toBe(true);
  });

  it('toggles match case, whole word and regex', async () => {
    await mountEditor('User user users');
    await typeSearch('user');
    expect(q('find-widget-count')?.textContent).toContain('of 3');

    q('find-widget-caseSensitive')!.click();
    await nextTick();
    expect(q('find-widget-count')?.textContent).toContain('of 2');

    q('find-widget-wholeWord')!.click();
    await nextTick();
    expect(q('find-widget-count')?.textContent).toContain('of 1');
    expect(q('find-widget-wholeWord')?.getAttribute('aria-pressed')).toBe(
      'true'
    );

    await press(q('find-widget-search')!, 'r', { altKey: true, code: 'KeyR' });
    await typeSearch('us(er)+');
    expect(q('find-widget-count')?.textContent).toContain('of 1');
  });

  it('replaces one match and all matches with preserve case', async () => {
    await mountEditor('User user USER');
    await typeSearch('user');

    q('find-widget-toggle-replace')!.click();
    await nextTick();

    const replace = q('find-widget-replace') as HTMLInputElement;

    replace.value = 'account';
    replace.dispatchEvent(new Event('input'));
    await nextTick();

    await press(replace, 'Enter');
    expect(view!.state.doc.toString()).toBe('account user USER');

    q('find-widget-preserveCase')!.click();
    await nextTick();
    q('find-widget-replace-all')!.click();
    await nextTick();

    expect(view!.state.doc.toString()).toBe('account account ACCOUNT');
  });

  it('limits the search to the selection', async () => {
    await mountEditor('a a a a');
    view!.dispatch({ selection: { anchor: 2, head: 5 } });

    q('find-widget-inSelection')!.click();
    await nextTick();
    await typeSearch('a');

    expect(q('find-widget-count')?.textContent).toContain('of 2');
    expect(view!.dom.querySelector('.cm-findInSelection')).not.toBeNull();
  });

  it('walks the search history with the arrow keys', async () => {
    await mountEditor('alpha beta');
    await typeSearch('alpha');
    await press(q('find-widget-search')!, 'Enter');
    await typeSearch('beta');
    await press(q('find-widget-search')!, 'Enter');

    const input = q('find-widget-search') as HTMLInputElement;

    await press(input, 'ArrowUp');
    expect(input.value).toBe('beta');
    await press(input, 'ArrowUp');
    expect(input.value).toBe('alpha');
    await press(input, 'ArrowDown');
    expect(input.value).toBe('beta');
  });

  it('hides replace in read-only editors', async () => {
    await mountEditor('select 1', true);

    expect(q('find-widget-toggle-replace')).toBeNull();
    expect(q('find-widget-replace')).toBeNull();
  });

  it('closes with Escape', async () => {
    await mountEditor('select 1');
    await press(q('find-widget-search')!, 'Escape');

    expect(view!.dom.querySelector('.cm-find-widget')).toBeNull();
  });

  it('reopens with the previous query', async () => {
    await mountEditor('select 1');
    await typeSearch('select');
    closeSearchPanel(view!);
    openSearchPanel(view!);
    await nextTick();

    expect((q('find-widget-search') as HTMLInputElement).value).toBe('select');
  });
  it('shows a muted "No results" before anything is typed', async () => {
    await mountEditor('select 1');

    const count = q('find-widget-count')!;

    expect(count.textContent?.trim()).toBe('No results');
    expect(count.className).toContain('text-muted-foreground/50');
    expect(count.className).not.toContain('text-destructive');

    await typeSearch('nothing');
    expect(q('find-widget-count')!.className).toContain('text-destructive');

    await typeSearch('');
    expect(q('find-widget-count')?.textContent?.trim()).toBe('No results');
    expect(q('find-widget-count')!.className).toContain(
      'text-muted-foreground/50'
    );
  });
});
