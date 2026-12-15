import { computed, effectScope, ref } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRedisKeyListing } from '~/components/modules/management/redis-browser/hooks/useRedisKeyListing';
import type { Connection } from '~/core/stores';
import { RedisBrowserViewMode } from '~/core/stores/useRedisWorkspaceStore';

const fetchMock = vi.fn().mockResolvedValue({});
vi.stubGlobal('$fetch', fetchMock);

const connection = {
  id: 'redis-1',
  method: 'string',
  connectionString: 'redis://localhost:6379',
} as unknown as Connection;

const page = (keys: string[], done = true, cursor = '0') => ({
  cursor,
  done,
  keys: keys.map(key => ({ key, type: 'string', ttl: -1 })),
  folders: [],
  scanned: keys.length,
  totalKeys: keys.length,
});

const setup = (viewMode = RedisBrowserViewMode.List) => {
  const scope = effectScope();
  const listing = scope.run(() =>
    useRedisKeyListing({
      connection: computed(() => connection),
      databaseIndex: ref(0),
      viewMode: ref(viewMode),
      search: ref(''),
    })
  )!;

  return { scope, listing };
};

describe('useRedisKeyListing', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('turns the first-load spinner off once the first page arrives', async () => {
    let resolvePage: (value: unknown) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolvePage = resolve;
      })
    );

    const { scope, listing } = setup();
    // Read once, as the template does, so the computed caches a value.
    expect(listing.initialLoading.value).toBe(true);

    resolvePage(page(['a', 'b']));
    await flushPromises();

    expect(listing.initialLoading.value).toBe(false);
    expect(listing.activeListing.value?.done).toBe(true);
    expect(listing.activeListing.value?.keyOrder).toEqual(['a', 'b']);
    scope.stop();
  });

  it('asks for small pages and stays on the first page until more is wanted', async () => {
    fetchMock.mockResolvedValueOnce(page(['a'], false, '17'));

    const { scope } = setup();
    await flushPromises();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].body).toEqual(
      expect.objectContaining({ mode: 'flat', pageSize: 200, cursor: '0' })
    );
    scope.stop();
  });

  it('pauses automatic browsing after two pages with nothing new', async () => {
    fetchMock.mockResolvedValue({
      ...page([], false, '9'),
      totalKeys: 5_000_000,
    });

    const { scope, listing } = setup(RedisBrowserViewMode.Tree);
    await flushPromises();
    await listing.loadMore();
    await flushPromises();
    // Paused now: automatic calls do nothing until a click.
    await listing.loadMore();
    await flushPromises();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(listing.activeListing.value?.paused).toBe(true);
    scope.stop();
  });
});
