import { defineComponent, h, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FileTree from '~/components/base/tree-folder/FileTree.vue';
import type { FileNode } from '~/components/base/tree-folder/types';

const { scrollToIndexMock } = vi.hoisted(() => ({
  scrollToIndexMock: vi.fn(),
}));

vi.mock('@tanstack/vue-virtual', () => ({
  useVirtualizer: (options: any) => {
    const getCount = () => {
      const value = options.count;
      return typeof value === 'function' ? value() : value;
    };

    return ref({
      scrollOffset: 0,
      scrollToIndex: scrollToIndexMock,
      scrollToOffset: vi.fn(),
      getTotalSize: () => getCount() * 24,
      getVirtualItems: () =>
        Array.from({ length: getCount() }, (_, index) => ({
          key: index,
          index,
          size: 24,
          start: index * 24,
        })),
    });
  },
}));

const treeData: Record<string, FileNode> = {
  root: {
    id: 'root',
    parentId: null,
    name: 'root',
    type: 'folder',
    depth: 0,
    children: ['src'],
  },
  src: {
    id: 'src',
    parentId: 'root',
    name: 'src',
    type: 'folder',
    depth: 1,
    children: ['index.ts'],
  },
  'index.ts': {
    id: 'index.ts',
    parentId: 'src',
    name: 'index.ts',
    type: 'file',
    depth: 2,
  },
};

const TreeRowStub = defineComponent({
  name: 'TreeRow',
  props: {
    node: {
      type: Object,
      required: true,
    },
  },
  emits: [
    'click',
    'dblclick',
    'toggle',
    'dragstart',
    'dragover',
    'dragleave',
    'dragend',
    'drop',
    'contextmenu',
    'rename',
    'editing-change',
    'cancel-rename',
  ],
  setup(props, { emit }) {
    return () =>
      h(
        'div',
        {
          class: 'tree-row',
          'data-node-id': (props.node as any).id,
          onClick: (event: MouseEvent) => emit('click', event),
          onDblclick: (event: MouseEvent) => emit('dblclick', event),
          onContextmenu: (event: MouseEvent) => emit('contextmenu', event),
        },
        [
          h(
            'button',
            {
              class: 'toggle-btn',
              onClick: (event: MouseEvent) => {
                event.stopPropagation();
                emit('toggle');
              },
            },
            'toggle'
          ),
          h('span', (props.node as any).name),
        ]
      );
  },
});

const mountTree = (props?: Partial<InstanceType<typeof FileTree>['$props']>) =>
  mount(FileTree, {
    props: {
      initialData: treeData,
      delayFocus: 0,
      ...props,
    },
    global: {
      stubs: {
        Icon: true,
      },
    },
  });

describe('FileTree', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders root node from initial data', () => {
    const wrapper = mountTree();

    // Ensure onMounted data hydration has flushed
    return wrapper.vm.$nextTick().then(() => {
      expect(wrapper.text()).toContain('root');
    });
  });

  it('emits select and click when clicking a row', async () => {
    const wrapper = mountTree();

    await wrapper.vm.$nextTick();

    await wrapper.find('.tree-row').trigger('click');
    expect(wrapper.emitted('select')?.[0]).toEqual([['root']]);
    expect(wrapper.emitted('click')?.[0]?.[0]).toBe('root');
  });

  it('expands folder when toggle is emitted', async () => {
    const wrapper = mountTree();

    await wrapper.vm.$nextTick();

    expect(wrapper.text()).not.toContain('src');

    await wrapper.find('.tree-row__chevron').trigger('click');

    expect(wrapper.text()).toContain('src');
  });

  it('expandAll exposed method expands all folders', async () => {
    const wrapper = mountTree();

    await (wrapper.vm as any).expandAll();
    await wrapper.vm.$nextTick();

    expect((wrapper.vm as any).isExpandedAll).toBe(true);
    expect(wrapper.text()).toContain('src');
  });

  it('collapseAll exposed method collapses all folders', async () => {
    const wrapper = mountTree();

    await (wrapper.vm as any).expandAll();
    await wrapper.vm.$nextTick();

    await (wrapper.vm as any).collapseAll();
    await wrapper.vm.$nextTick();

    expect((wrapper.vm as any).isExpandedAll).toBe(false);
    expect(wrapper.text()).not.toContain('src');
  });

  it('focusItem warns when node id does not exist', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const wrapper = mountTree();

    (wrapper.vm as any).focusItem('missing-node');

    expect(warnSpy).toHaveBeenCalledWith('Node missing-node not found');
    warnSpy.mockRestore();
  });

  it('focusItem expands parent chain and emits selection', async () => {
    const wrapper = mountTree({ delayFocus: 0 });

    (wrapper.vm as any).focusItem('index.ts');
    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    const selectEvents = wrapper.emitted('select') || [];
    expect(
      selectEvents.some(
        payload => JSON.stringify(payload) === JSON.stringify([['index.ts']])
      )
    ).toBe(true);
    expect(scrollToIndexMock).toHaveBeenCalled();
  });

  it('clearSelection exposed method emits empty selection', () => {
    const wrapper = mountTree();

    (wrapper.vm as any).clearSelection();

    const selectEvents = wrapper.emitted('select') || [];
    expect(
      selectEvents.some(
        payload => JSON.stringify(payload) === JSON.stringify([[]])
      )
    ).toBe(true);
  });

  it('clears selection on background click', async () => {
    const wrapper = mountTree();

    await wrapper.find('.file-tree').trigger('click');

    const selectEvents = wrapper.emitted('select') || [];
    expect(selectEvents[selectEvents.length - 1]).toEqual([[]]);
  });

  it('emits delete with the focused node id when Delete is pressed', async () => {
    const wrapper = mountTree();

    await wrapper.vm.$nextTick();
    await wrapper.find('.tree-row').trigger('click');
    await wrapper.find('.file-tree').trigger('keydown', { key: 'Delete' });

    expect(wrapper.emitted('delete')?.[0]?.[0]).toBe('root');
  });

  it('emits delete when Backspace is pressed on a focused node', async () => {
    const wrapper = mountTree();

    await wrapper.vm.$nextTick();
    await wrapper.find('.tree-row').trigger('click');
    await wrapper.find('.file-tree').trigger('keydown', { key: 'Backspace' });

    expect(wrapper.emitted('delete')?.[0]?.[0]).toBe('root');
  });

  it('auto-expands all folders when searchQuery is provided and restores on clear', async () => {
    const saveMock = vi.fn();
    const persistenceExtension = {
      loadExpandedIds: () => ['root'],
      saveExpandedIds: saveMock,
    };

    const wrapper = mountTree({
      initExpandedIds: ['root'],
      persistenceExtension,
    });

    await wrapper.vm.$nextTick();
    expect((wrapper.vm as any).isExpandedAll).toBe(false);
    expect(wrapper.text()).toContain('root');
    expect(wrapper.text()).toContain('src');
    // Before search, 'src' folder is collapsed, so 'index.ts' is not rendered
    expect(wrapper.text()).not.toContain('index.ts');

    // Keystroke 1: user types 'ind'
    await wrapper.setProps({ searchQuery: 'ind' });
    await wrapper.vm.$nextTick();

    expect((wrapper.vm as any).isExpandedAll).toBe(true);
    expect(wrapper.text()).toContain('index.ts');

    // Keystroke 2: user types 'index' (intermediate keystroke should preserve original snapshot)
    await wrapper.setProps({ searchQuery: 'index' });
    await wrapper.vm.$nextTick();

    expect((wrapper.vm as any).isExpandedAll).toBe(true);
    expect(wrapper.text()).toContain('index.ts');

    // Clear searchQuery -> restores exact previous expansion ('root' only, 'src' collapsed)
    await wrapper.setProps({ searchQuery: '' });
    await wrapper.vm.$nextTick();

    expect((wrapper.vm as any).isExpandedAll).toBe(false);
    expect(wrapper.text()).not.toContain('index.ts');

    // Ensure persistence was restored with original state ('root' only)
    const lastSaveCall = saveMock.mock.calls[saveMock.mock.calls.length - 1];
    expect(lastSaveCall?.[0]).toEqual(['root']);
  });

  it('does not auto-expand when autoExpandOnSearch is false', async () => {
    const wrapper = mountTree({
      initExpandedIds: ['root'],
      autoExpandOnSearch: false,
      storageKey: 'test-no-auto-expand',
    });

    await wrapper.vm.$nextTick();
    expect((wrapper.vm as any).isExpandedAll).toBe(false);
    expect(wrapper.text()).not.toContain('index.ts');

    await wrapper.setProps({ searchQuery: 'index' });
    await wrapper.vm.$nextTick();

    // Stays collapsed
    expect((wrapper.vm as any).isExpandedAll).toBe(false);
    expect(wrapper.text()).not.toContain('index.ts');
  });

  describe('sort', () => {
    const folder = (
      id: string,
      parentId: string | null,
      children: string[]
    ): FileNode => ({
      id,
      parentId,
      name: id,
      type: 'folder',
      depth: 0,
      children,
    });
    const file = (id: string, parentId: string | null): FileNode => ({
      id,
      parentId,
      name: id,
      type: 'file',
      depth: 0,
    });

    // b/ { y/ { 2, 1 }, x }, a/ { d, c }
    const buildData = (): Record<string, FileNode> => ({
      b: folder('b', null, ['y', 'x']),
      y: folder('y', 'b', ['2', '1']),
      '2': file('2', 'y'),
      '1': file('1', 'y'),
      x: file('x', 'b'),
      a: folder('a', null, ['d', 'c']),
      d: file('d', 'a'),
      c: file('c', 'a'),
    });

    const rowNames = (wrapper: ReturnType<typeof mountTree>) =>
      wrapper
        .findAll('.tree-row')
        .map(row => row.attributes('data-testid')?.replace('tree-row-', ''));

    const mountSorted = async (
      sort: { order: 'asc' | 'desc' | null; depth: number | null },
      extra: Record<string, unknown> = {}
    ) => {
      const wrapper = mountTree({
        initialData: buildData(),
        storageKey: `sort-test-${Math.random()}`,
        sort: { foldersFirst: true, ...sort },
        ...extra,
      } as any);
      await wrapper.vm.$nextTick();
      await (wrapper.vm as any).expandAll();
      await wrapper.vm.$nextTick();
      return wrapper;
    };

    it('keeps the data order without a sort', async () => {
      const wrapper = await mountSorted({ order: null, depth: null });
      expect(rowNames(wrapper)).toEqual([
        'b',
        'y',
        '2',
        '1',
        'x',
        'a',
        'd',
        'c',
      ]);
    });

    it('sorts every level', async () => {
      const wrapper = await mountSorted({ order: 'asc', depth: null });
      expect(rowNames(wrapper)).toEqual([
        'a',
        'c',
        'd',
        'b',
        'y',
        '1',
        '2',
        'x',
      ]);
    });

    it('sorts only the first N levels', async () => {
      const wrapper = await mountSorted({ order: 'asc', depth: 2 });
      // Levels 1 and 2 sorted, level 3 (inside y) keeps 2, 1
      expect(rowNames(wrapper)).toEqual([
        'a',
        'c',
        'd',
        'b',
        'y',
        '2',
        '1',
        'x',
      ]);
    });

    it('counts levels below the root when root order is kept', async () => {
      const wrapper = await mountSorted(
        { order: 'asc', depth: 1 },
        { keepRootOrder: true }
      );
      expect(rowNames(wrapper)).toEqual([
        'b',
        'y',
        '2',
        '1',
        'x',
        'a',
        'c',
        'd',
      ]);
    });

    it('re-sorts after the data changes in place', async () => {
      const data = buildData();
      const wrapper = mountTree({
        initialData: data,
        storageKey: `sort-test-${Math.random()}`,
        sort: { order: 'asc', foldersFirst: true, depth: null },
      } as any);
      await wrapper.vm.$nextTick();
      await (wrapper.vm as any).expandAll();
      await wrapper.vm.$nextTick();

      data.a.children!.push('b0');
      data.b0 = file('b0', 'a');
      await wrapper.setProps({ initialData: { ...data } });
      await wrapper.vm.$nextTick();

      expect(rowNames(wrapper).slice(0, 4)).toEqual(['a', 'b0', 'c', 'd']);
    });
  });
});
