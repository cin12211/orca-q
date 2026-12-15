import { computed, defineComponent, h, KeepAlive, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import RedisKeyTree from '~/components/modules/management/redis-browser/components/RedisKeyTree.vue';
import {
  createListing,
  folderListingId,
  mergeRedisKeyPage,
  ROOT_LISTING_ID,
  type RedisKeyListing,
  type RedisListingKind,
} from '~/components/modules/management/redis-browser/utils/redisKeyListing';

const redisKeys = [
  {
    key: 'inventory:1',
    type: 'hash',
    ttl: -1,
    memoryUsage: 512,
    memoryUsageHuman: '512 B',
  },
  {
    key: 'orders:1',
    type: 'string',
    ttl: 120,
    memoryUsage: 1024,
    memoryUsageHuman: '1.0 KB',
  },
  {
    key: 'orders:2',
    type: 'hash',
    ttl: -1,
    memoryUsage: 256,
    memoryUsageHuman: '256 B',
  },
];

/**
 * The listing state RedisKeyTree reads, filled the way useRedisKeyListing
 * fills it: tree mode lists the root and each opened folder, list and search
 * modes one flat listing.
 */
const makeListingState = (
  kind: RedisListingKind,
  options: { done?: boolean; paused?: boolean } = {}
) => {
  const done = options.done ?? true;
  const listings = new Map<string, RedisKeyListing>();
  const activeId = kind === 'tree' ? ROOT_LISTING_ID : kind;

  if (kind === 'tree') {
    const root = createListing(ROOT_LISTING_ID);
    mergeRedisKeyPage(root, {
      cursor: '0',
      done: true,
      keys: [],
      folders: [
        { path: 'inventory', name: 'inventory', keyCount: 1 },
        { path: 'orders', name: 'orders', keyCount: 2 },
      ],
    });
    const orders = createListing(folderListingId('orders'), 'orders:');
    mergeRedisKeyPage(orders, {
      cursor: '0',
      done: true,
      keys: redisKeys.filter(item => item.key.startsWith('orders:')),
      folders: [],
    });
    listings.set(root.id, root);
    listings.set(orders.id, orders);
  } else {
    const flat = createListing(activeId);
    mergeRedisKeyPage(flat, {
      cursor: done ? '0' : '9',
      done,
      keys: redisKeys,
      folders: [],
      scanned: redisKeys.length,
    });
    flat.paused = !!options.paused;
    listings.set(flat.id, flat);
  }

  return {
    kind: computed(() => kind),
    version: ref(0),
    activeListingId: computed(() => activeId),
    activeListing: computed(() => listings.get(activeId) ?? null),
    totalKeys: ref<number | null>(10),
    getListings: () => listings,
  };
};

/**
 * FileTree draws rows through a virtual list, which renders nothing in
 * happy-dom (no layout). This stand-in draws every row with its meta slot,
 * which is where the "load more" row starts the next page.
 */
const RowsFileTreeStub = defineComponent({
  name: 'FileTree',
  props: {
    initialData: { type: Object, default: () => ({}) },
  },
  emits: ['click', 'contextmenu', 'delete'],
  setup(props, { emit, expose, slots }) {
    expose({
      focusItem: vi.fn(),
      clearSelection: vi.fn(),
      collapseAll: vi.fn(),
      expandAll: vi.fn(),
      isExpandedAll: false,
    });

    return () =>
      h(
        'div',
        Object.values(
          props.initialData as Record<string, { id: string; name: string }>
        ).map(node =>
          h('button', { key: node.id, onClick: () => emit('click', node.id) }, [
            node.name,
            slots.meta?.({ node }),
          ])
        )
      );
  },
});

const mountWithRows = (props: Record<string, unknown>) =>
  mount(RedisKeyTree, {
    props: props as never,
    global: { stubs: { FileTree: RowsFileTreeStub } },
  });

describe('RedisKeyTree lazy listing', () => {
  it('renders full keys in list mode and emits the selected key', async () => {
    const wrapper = mountWithRows({
      listing: makeListingState('flat'),
      viewMode: 'list',
    });

    const items = wrapper.findAll('button');

    expect(wrapper.text()).toContain('inventory:1');
    expect(wrapper.text()).toContain('orders:1');
    expect(wrapper.text()).toContain('3 of 10 keys loaded');

    await items[0]?.trigger('click');

    expect(wrapper.emitted('select')).toEqual([['inventory:1']]);
  });

  it('starts loading a folder when its placeholder row comes on screen', async () => {
    const listing = makeListingState('tree');
    listing.getListings().delete(folderListingId('orders'));

    const wrapper = mountWithRows({ listing, viewMode: 'tree' });
    await wrapper.vm.$nextTick();

    // The stand-in draws every row, closed folders' children included.
    expect(wrapper.emitted('load-more')).toEqual(
      expect.arrayContaining([
        [folderListingId('inventory'), { manual: false }],
        [folderListingId('orders'), { manual: false }],
      ])
    );
  });

  it('loads the next page as soon as the end of the list is on screen', async () => {
    const wrapper = mountWithRows({
      listing: makeListingState('flat', { done: false }),
      viewMode: 'list',
    });

    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('load-more')?.[0]).toEqual([
      'flat',
      { manual: false },
    ]);
  });

  it('waits for a click once automatic loading has paused', async () => {
    const wrapper = mountWithRows({
      listing: makeListingState('search', { done: false, paused: true }),
      viewMode: 'list',
      searchQuery: 'order',
    });

    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('load-more')).toBeUndefined();
    expect(wrapper.text()).toContain('Click to keep searching');
    expect(wrapper.text()).toContain('3 matches so far');

    const moreRow = wrapper
      .findAll('button')
      .find(button => button.text().includes('Click to keep searching'));
    await moreRow?.trigger('click');

    expect(wrapper.emitted('load-more')?.[0]).toEqual([
      'search',
      { manual: true },
    ]);
  });

  it('shows the empty state only once the listing is complete and empty', () => {
    const listing = makeListingState('flat');
    const flat = listing.getListings().get('flat')!;
    flat.keys.clear();
    flat.keyOrder = [];

    const wrapper = mountWithRows({ listing, viewMode: 'list' });

    expect(wrapper.text()).toContain('No keys found');
  });
});

const createFileTreeStub = () => {
  const focusItem = vi.fn();
  const clearSelection = vi.fn();

  const stub = defineComponent({
    name: 'FileTree',
    props: {
      initialData: { type: Object, default: () => ({}) },
      initExpandedIds: { type: Array, default: () => [] },
      storageKey: { type: String, default: '' },
      allowDragAndDrop: { type: Boolean, default: false },
      delayFocus: { type: Number, default: 0 },
    },
    emits: ['click', 'contextmenu', 'delete'],
    setup(_, { expose }) {
      expose({
        focusItem,
        clearSelection,
        collapseAll: vi.fn(),
        expandAll: vi.fn(),
        isExpandedAll: false,
      });
    },
    render: () => h('div', { class: 'filetree-stub' }),
  });

  return { stub, focusItem, clearSelection };
};

describe('RedisKeyTree focus behavior', () => {
  it('does not re-focus the row on a direct click (already highlighted by FileTree itself)', async () => {
    const { stub, focusItem } = createFileTreeStub();
    const wrapper = mount(RedisKeyTree, {
      props: { listing: makeListingState('flat'), viewMode: 'list' },
      global: { stubs: { FileTree: stub } },
    });

    await wrapper.vm.$nextTick();
    focusItem.mockClear();

    const fileTreeStub = wrapper.findComponent(stub);
    await fileTreeStub.vm.$emit('click', 'redis-key:inventory:1');
    await wrapper.setProps({ selectedKey: 'inventory:1' });
    await wrapper.vm.$nextTick();

    expect(focusItem).not.toHaveBeenCalled();
  });

  it('focuses the selected key when the component is (re)activated with a key already selected', async () => {
    const { stub, focusItem } = createFileTreeStub();

    const KeepAliveHost = defineComponent({
      setup() {
        const show = ref(true);
        return { show };
      },
      render() {
        return h(KeepAlive, null, {
          default: () =>
            this.show
              ? h(RedisKeyTree, {
                  listing: makeListingState('flat'),
                  selectedKey: 'inventory:1',
                  viewMode: 'list',
                })
              : null,
        });
      },
    });

    const wrapper = mount(KeepAliveHost, {
      global: { stubs: { FileTree: stub } },
    });

    await wrapper.vm.$nextTick();
    focusItem.mockClear();

    (wrapper.vm as any).show = false;
    await wrapper.vm.$nextTick();
    (wrapper.vm as any).show = true;
    await wrapper.vm.$nextTick();

    expect(focusItem).toHaveBeenCalledWith('redis-key:inventory:1');
  });
});

const createBaseContextMenuStub = () => {
  let lastItems: any[] = [];

  const stub = defineComponent({
    name: 'BaseContextMenu',
    props: {
      contextMenuItems: { type: Array, default: () => [] },
    },
    emits: ['onClearContextMenu'],
    setup(props, { slots }) {
      return () => {
        lastItems = props.contextMenuItems as any[];
        return h('div', { class: 'context-menu-stub' }, slots.default?.());
      };
    },
  });

  return { stub, getLastItems: () => lastItems };
};

describe('RedisKeyTree group click', () => {
  it('emits open-group with the prefix and stats when a folder node is clicked in tree view', async () => {
    const { stub } = createFileTreeStub();
    const wrapper = mount(RedisKeyTree, {
      props: { listing: makeListingState('tree'), viewMode: 'tree' },
      global: { stubs: { FileTree: stub } },
    });

    await wrapper.vm.$nextTick();
    const fileTreeStub = wrapper.findComponent(stub);
    await fileTreeStub.vm.$emit('click', 'redis-group:orders');

    expect(wrapper.emitted('open-group')?.[0]).toEqual([
      'orders',
      { keyCount: 2, memoryUsage: undefined },
    ]);
    expect(wrapper.emitted('select')).toBeUndefined();
  });

  it('does not emit select when a folder node is clicked', async () => {
    const { stub } = createFileTreeStub();
    const wrapper = mount(RedisKeyTree, {
      props: { listing: makeListingState('tree'), viewMode: 'tree' },
      global: { stubs: { FileTree: stub } },
    });

    await wrapper.vm.$nextTick();
    const fileTreeStub = wrapper.findComponent(stub);
    await fileTreeStub.vm.$emit('click', 'redis-key:orders:1');

    expect(wrapper.emitted('select')).toEqual([['orders:1']]);
    expect(wrapper.emitted('open-group')).toBeUndefined();
  });
});

describe('RedisKeyTree delete', () => {
  it('emits delete-key with immediate:false on a plain Delete keypress for a focused key', async () => {
    const { stub } = createFileTreeStub();
    const wrapper = mount(RedisKeyTree, {
      props: { listing: makeListingState('flat'), viewMode: 'list' },
      global: { stubs: { FileTree: stub } },
    });

    await wrapper.vm.$nextTick();
    const fileTreeStub = wrapper.findComponent(stub);
    await fileTreeStub.vm.$emit('delete', 'redis-key:inventory:1', {
      metaKey: false,
      ctrlKey: false,
    });

    expect(wrapper.emitted('delete-key')?.[0]).toEqual([
      'inventory:1',
      { immediate: false },
    ]);
  });

  it('emits delete-key with immediate:true when Cmd/Ctrl+Delete is pressed on a focused key', async () => {
    const { stub } = createFileTreeStub();
    const wrapper = mount(RedisKeyTree, {
      props: { listing: makeListingState('flat'), viewMode: 'list' },
      global: { stubs: { FileTree: stub } },
    });

    await wrapper.vm.$nextTick();
    const fileTreeStub = wrapper.findComponent(stub);
    await fileTreeStub.vm.$emit('delete', 'redis-key:inventory:1', {
      metaKey: true,
      ctrlKey: false,
    });

    expect(wrapper.emitted('delete-key')?.[0]).toEqual([
      'inventory:1',
      { immediate: true },
    ]);
  });

  it('emits delete-group with the group prefix when a folder node is deleted via keyboard', async () => {
    const { stub } = createFileTreeStub();
    const wrapper = mount(RedisKeyTree, {
      props: { listing: makeListingState('tree'), viewMode: 'tree' },
      global: { stubs: { FileTree: stub } },
    });

    await wrapper.vm.$nextTick();
    const fileTreeStub = wrapper.findComponent(stub);
    await fileTreeStub.vm.$emit('delete', 'redis-group:orders', {
      metaKey: false,
      ctrlKey: false,
    });

    expect(wrapper.emitted('delete-group')?.[0]).toEqual(['orders']);
  });

  it('resolves a right-clicked key node into a Delete context menu action that emits delete-key', async () => {
    const { stub: fileTreeStub } = createFileTreeStub();
    const { stub: contextMenuStub, getLastItems } = createBaseContextMenuStub();

    const wrapper = mount(RedisKeyTree, {
      props: { listing: makeListingState('flat'), viewMode: 'list' },
      global: {
        stubs: { FileTree: fileTreeStub, BaseContextMenu: contextMenuStub },
      },
    });

    await wrapper.vm.$nextTick();
    const treeStub = wrapper.findComponent(fileTreeStub);
    await treeStub.vm.$emit(
      'contextmenu',
      'redis-key:inventory:1',
      new MouseEvent('contextmenu')
    );
    await wrapper.vm.$nextTick();

    const items = getLastItems();
    const deleteAction = items.find(item => item.title === 'Delete');
    deleteAction?.select?.();

    expect(wrapper.emitted('delete-key')?.[0]).toEqual([
      'inventory:1',
      { immediate: false },
    ]);
  });
});
