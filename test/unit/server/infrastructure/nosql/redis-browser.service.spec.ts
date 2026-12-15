import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EConnectionMethod } from '~/core/types/entities/connection.entity';
import {
  deleteRedisKeys,
  getRedisKeyDetail,
  listRedisKeyPage,
  listRedisKeys,
  updateRedisKeyValue,
} from '~/server/infrastructure/nosql/redis/redis-browser.service';

const { clientMock, closeMock, createRedisRuntimeClientMock } = vi.hoisted(
  () => {
    const clientMock = {
      scan: vi.fn(),
      select: vi.fn(),
      type: vi.fn(),
      ttl: vi.fn(),
      get: vi.fn(),
      set: vi.fn(),
      strLen: vi.fn(),
      sendCommand: vi.fn(),
      expire: vi.fn(),
      persist: vi.fn(),
      del: vi.fn(),
      unlink: vi.fn(),
      hSet: vi.fn(),
      rPush: vi.fn(),
      sAdd: vi.fn(),
      zAdd: vi.fn(),
      dbSize: vi.fn(),
      multi: vi.fn(),
    };

    // Pipelines run the same mocked commands, in order, as one batch.
    clientMock.multi.mockImplementation(() => {
      const calls: Array<() => Promise<unknown>> = [];
      const pipeline = {
        type: (key: string) => {
          calls.push(() => clientMock.type(key));
          return pipeline;
        },
        ttl: (key: string) => {
          calls.push(() => clientMock.ttl(key));
          return pipeline;
        },
        sendCommand: (args: string[]) => {
          calls.push(() => clientMock.sendCommand(args));
          return pipeline;
        },
        execAsPipeline: () => Promise.all(calls.map(call => call())),
      };

      return pipeline;
    });

    const closeMock = vi.fn().mockResolvedValue(undefined);
    const createRedisRuntimeClientMock = vi.fn().mockResolvedValue({
      client: clientMock,
      close: closeMock,
    });

    return {
      clientMock,
      closeMock,
      createRedisRuntimeClientMock,
    };
  }
);

vi.mock(
  '~/server/infrastructure/nosql/redis/redis.client',
  async importOriginal => {
    const actual =
      await importOriginal<
        typeof import('~/server/infrastructure/nosql/redis/redis.client')
      >();

    return {
      ...actual,
      createRedisRuntimeClient: createRedisRuntimeClientMock,
    };
  }
);

describe('updateRedisKeyValue', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    clientMock.type.mockResolvedValue('string');
    clientMock.ttl.mockResolvedValue(120);
    clientMock.scan.mockResolvedValue({ cursor: 0, keys: [] });
    clientMock.select.mockResolvedValue('OK');
    clientMock.get.mockResolvedValue('paid');
    clientMock.set.mockResolvedValue('OK');
    clientMock.strLen.mockResolvedValue(4);
    clientMock.sendCommand.mockResolvedValue(null);
    clientMock.expire.mockResolvedValue(1);
    clientMock.persist.mockResolvedValue(1);
  });

  it('returns key memory usage in the Redis browser list response', async () => {
    clientMock.scan.mockResolvedValue({
      cursor: 0,
      keys: ['orders:1', 'orders:2'],
    });
    clientMock.type.mockImplementation(async (key: string) =>
      key === 'orders:1' ? 'string' : 'hash'
    );
    clientMock.ttl.mockImplementation(async (key: string) =>
      key === 'orders:1' ? 120 : -1
    );
    clientMock.sendCommand.mockImplementation(async (args: string[]) => {
      if (args[0] === 'MEMORY' && args[1] === 'USAGE') {
        return args[2] === 'orders:1' ? 1024 : 256;
      }

      return null;
    });

    const result = await listRedisKeys({
      method: EConnectionMethod.STRING,
      url: 'redis://127.0.0.1:6379/0',
    });

    expect(result).toEqual({
      cursor: '0',
      truncated: false,
      keys: [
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
      ],
    });
    expect(closeMock).toHaveBeenCalled();
  });

  it('continues scanning until it collects the full key list for the browser response', async () => {
    clientMock.scan
      .mockResolvedValueOnce({
        cursor: 12,
        keys: ['orders:1'],
      })
      .mockResolvedValueOnce({
        cursor: 0,
        keys: ['feature:enabled'],
      });
    clientMock.type.mockImplementation(async (key: string) =>
      key === 'orders:1' ? 'string' : 'set'
    );
    clientMock.ttl.mockResolvedValue(-1);
    clientMock.sendCommand.mockImplementation(async (args: string[]) => {
      if (args[0] === 'MEMORY' && args[1] === 'USAGE') {
        return args[2] === 'orders:1' ? 1024 : 512;
      }

      return null;
    });

    const result = await listRedisKeys(
      {
        method: EConnectionMethod.STRING,
        url: 'redis://127.0.0.1:6379/0',
      },
      {
        count: 150,
      }
    );

    expect(clientMock.scan).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      cursor: '0',
      truncated: false,
      keys: [
        {
          key: 'orders:1',
          type: 'string',
          ttl: -1,
          memoryUsage: 1024,
          memoryUsageHuman: '1.0 KB',
        },
        {
          key: 'feature:enabled',
          type: 'set',
          ttl: -1,
          memoryUsage: 512,
          memoryUsageHuman: '512 B',
        },
      ],
    });
  });

  it('preserves the current TTL when saving a string without an explicit TTL change', async () => {
    await updateRedisKeyValue(
      {
        method: EConnectionMethod.STRING,
        url: 'redis://127.0.0.1:6379/0',
      },
      'orders:1',
      {
        previewKind: 'text',
        value: 'paid',
      }
    );

    expect(clientMock.set).toHaveBeenCalledWith('orders:1', 'paid');
    expect(clientMock.expire).toHaveBeenCalledWith('orders:1', 120);
    expect(clientMock.persist).not.toHaveBeenCalled();
    expect(closeMock).toHaveBeenCalled();
  });

  it('persists the key when the editor clears the TTL explicitly', async () => {
    await updateRedisKeyValue(
      {
        method: EConnectionMethod.STRING,
        url: 'redis://127.0.0.1:6379/0',
      },
      'orders:1',
      {
        previewKind: 'text',
        value: 'paid',
        ttlSeconds: null,
      }
    );

    expect(clientMock.persist).toHaveBeenCalledWith('orders:1');
  });
});

describe('getRedisKeyDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clientMock.select.mockResolvedValue('OK');
    clientMock.type.mockResolvedValue('string');
    clientMock.ttl.mockResolvedValue(120);
    clientMock.get.mockResolvedValue('paid');
    clientMock.strLen.mockResolvedValue(4);
    clientMock.sendCommand.mockResolvedValue(null);
  });

  it('resolves ttl, value, memory usage and encoding concurrently instead of sequentially', async () => {
    const callOrder: string[] = [];
    let ttlResolve!: () => void;
    let getResolve!: () => void;

    clientMock.ttl.mockImplementation(
      () =>
        new Promise(resolve => {
          callOrder.push('ttl:start');
          ttlResolve = () => {
            callOrder.push('ttl:end');
            resolve(120);
          };
        })
    );
    clientMock.get.mockImplementation(
      () =>
        new Promise(resolve => {
          callOrder.push('get:start');
          getResolve = () => {
            callOrder.push('get:end');
            resolve('paid');
          };
        })
    );

    const detailPromise = getRedisKeyDetail(
      { method: EConnectionMethod.STRING, url: 'redis://127.0.0.1:6379/0' },
      'orders:1'
    );

    await vi.waitFor(() => {
      expect(callOrder).toContain('ttl:start');
      expect(callOrder).toContain('get:start');
    });

    ttlResolve();
    getResolve();

    await detailPromise;

    expect(callOrder.indexOf('get:start')).toBeLessThan(
      callOrder.indexOf('ttl:end')
    );
  });
});

describe('listRedisKeys scanning limits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clientMock.select.mockResolvedValue('OK');
    clientMock.type.mockResolvedValue('string');
    clientMock.ttl.mockResolvedValue(-1);
    clientMock.sendCommand.mockResolvedValue(null);
  });

  it('keeps scanning past the old 500-key default until the cursor is exhausted', async () => {
    const firstBatch = Array.from({ length: 300 }, (_, i) => `key:${i}`);
    const secondBatch = Array.from({ length: 300 }, (_, i) => `key:${i + 300}`);

    clientMock.scan
      .mockResolvedValueOnce({ cursor: 11, keys: firstBatch })
      .mockResolvedValueOnce({ cursor: 0, keys: secondBatch });

    const result = await listRedisKeys({
      method: EConnectionMethod.STRING,
      url: 'redis://127.0.0.1:6379/0',
    });

    expect(result.keys).toHaveLength(600);
    expect(result.truncated).toBe(false);
    expect(clientMock.scan).toHaveBeenCalledTimes(2);
  });

  it('stops at an explicit count and reports truncated when more keys remain', async () => {
    clientMock.scan
      .mockResolvedValueOnce({ cursor: 5, keys: ['a', 'b'] })
      .mockResolvedValueOnce({ cursor: 9, keys: ['c'] });

    const result = await listRedisKeys(
      { method: EConnectionMethod.STRING, url: 'redis://127.0.0.1:6379/0' },
      { count: 3 }
    );

    expect(result.keys.map(item => item.key)).toEqual(['a', 'b', 'c']);
    expect(result.truncated).toBe(true);
  });
});

describe('deleteRedisKeys', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clientMock.select.mockResolvedValue('OK');
    clientMock.unlink.mockResolvedValue(1);
  });

  it('unlinks a single key and returns the deleted count', async () => {
    const result = await deleteRedisKeys(
      { method: EConnectionMethod.STRING, url: 'redis://127.0.0.1:6379/0' },
      ['orders:1']
    );

    expect(clientMock.unlink).toHaveBeenCalledWith(['orders:1']);
    expect(result).toEqual({ deletedCount: 1 });
    expect(closeMock).toHaveBeenCalled();
  });

  it('chunks large key lists into batches of 500 for UNLINK', async () => {
    const keys = Array.from({ length: 1200 }, (_, i) => `bulk:${i}`);
    clientMock.unlink.mockImplementation(
      async (chunk: string[]) => chunk.length
    );

    const result = await deleteRedisKeys(
      { method: EConnectionMethod.STRING, url: 'redis://127.0.0.1:6379/0' },
      keys
    );

    expect(clientMock.unlink).toHaveBeenCalledTimes(3);
    expect(clientMock.unlink).toHaveBeenNthCalledWith(1, keys.slice(0, 500));
    expect(clientMock.unlink).toHaveBeenNthCalledWith(2, keys.slice(500, 1000));
    expect(clientMock.unlink).toHaveBeenNthCalledWith(3, keys.slice(1000));
    expect(result).toEqual({ deletedCount: 1200 });
  });
});

describe('listRedisKeyPage', () => {
  const input = {
    method: EConnectionMethod.STRING,
    url: 'redis://127.0.0.1:6379/0',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    clientMock.select.mockResolvedValue('OK');
    clientMock.type.mockResolvedValue('string');
    clientMock.ttl.mockResolvedValue(-1);
    clientMock.sendCommand.mockResolvedValue(null);
    clientMock.dbSize.mockResolvedValue(1234);
  });

  it('lists one folder level: direct keys with type and TTL, child folders with counts', async () => {
    clientMock.scan.mockResolvedValueOnce({
      cursor: 0,
      keys: ['orders:1', 'orders:eu:1', 'orders:eu:2', 'orders:us:1'],
    });
    clientMock.ttl.mockImplementation(async (key: string) =>
      key === 'orders:1' ? 60 : -1
    );

    const page = await listRedisKeyPage(input, {
      prefix: 'orders:',
      mode: 'tree',
    });

    expect(clientMock.scan).toHaveBeenCalledWith('0', {
      MATCH: 'orders:*',
      COUNT: 500,
    });
    expect(page).toEqual({
      cursor: '0',
      done: true,
      keys: [
        {
          key: 'orders:1',
          type: 'string',
          ttl: 60,
        },
      ],
      folders: [
        { path: 'orders:eu', name: 'eu', keyCount: 2 },
        { path: 'orders:us', name: 'us', keyCount: 1 },
      ],
      scanned: 4,
      totalKeys: 1234,
    });
    // The list does not ask for per-key memory any more.
    expect(clientMock.sendCommand).not.toHaveBeenCalled();
  });

  it('searches on the server, case-insensitively, as one flat list', async () => {
    clientMock.scan.mockResolvedValueOnce({
      cursor: 7,
      keys: ['app:User:1', 'cache:user'],
    });

    const page = await listRedisKeyPage(input, {
      search: 'user',
      mode: 'tree',
    });

    expect(clientMock.scan).toHaveBeenCalledWith('0', {
      MATCH: '*[uU][sS][eE][rR]*',
      COUNT: 500,
    });
    expect(page.keys.map(item => item.key)).toEqual([
      'app:User:1',
      'cache:user',
    ]);
    expect(page.folders).toEqual([]);
  });

  it('drops keys that expired between SCAN and the TYPE read', async () => {
    clientMock.scan.mockResolvedValueOnce({
      cursor: 0,
      keys: ['session:1', 'session:2'],
    });
    clientMock.type.mockImplementation(async (key: string) =>
      key === 'session:1' ? 'none' : 'hash'
    );

    const page = await listRedisKeyPage(input, { mode: 'flat' });

    expect(page.keys.map(item => item.key)).toEqual(['session:2']);
  });

  it('asks SCAN for about one page at a time in the flat list', async () => {
    clientMock.scan.mockResolvedValueOnce({ cursor: 0, keys: ['a', 'b'] });

    await listRedisKeyPage(input, { mode: 'flat', pageSize: 200 });

    expect(clientMock.scan).toHaveBeenCalledWith('0', {
      MATCH: '*',
      COUNT: 200,
    });
  });

  it('returns an unfinished empty page when the request was cancelled', async () => {
    const page = await listRedisKeyPage(input, {
      mode: 'flat',
      isAborted: () => true,
    });

    expect(clientMock.scan).not.toHaveBeenCalled();
    expect(page).toEqual(
      expect.objectContaining({ done: false, keys: [], folders: [] })
    );
  });
});
