import { describe, expect, it, vi } from 'vitest';
import {
  EInitializationErrorMode,
  type IConnectionInitialization,
} from '~/core/types/entities/connection.entity';
import {
  ConnectionInitializationError,
  hasInitialization,
  initializationCacheKeyPart,
  runInitialization,
  withInitializationPool,
} from '~/server/infrastructure/driver/initialization';

const init = (
  sql: string,
  onError: EInitializationErrorMode = EInitializationErrorMode.Stop
): IConnectionInitialization => ({ sql, onError });

describe('runInitialization', () => {
  it('runs the whole text as one block, exactly as typed', async () => {
    const sql = "SET a = 1;\nSET b = 'x;y';";
    const execute = vi.fn().mockResolvedValue(undefined);

    await runInitialization(init(sql), execute);

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(sql);
  });

  it('does nothing without initialization or with blank sql', async () => {
    const execute = vi.fn();
    expect(await runInitialization(undefined, execute)).toEqual([]);
    expect(await runInitialization(init('  \n '), execute)).toEqual([]);
    expect(execute).not.toHaveBeenCalled();
  });

  it('stop mode throws ConnectionInitializationError with the driver message', async () => {
    const run = runInitialization(init('SELEC 1'), async () => {
      throw new Error('boom');
    });

    await expect(run).rejects.toBeInstanceOf(ConnectionInitializationError);
    await expect(run).rejects.toMatchObject({
      code: 'ORCAQ_INITIALIZATION_SQL_FAILED',
      message: 'Initialization SQL failed: boom',
    });
  });

  it('ignore mode returns the failure as a warning', async () => {
    const warnings = await runInitialization(
      init('SELEC 1', EInitializationErrorMode.Ignore),
      async () => {
        throw new Error('nope');
      }
    );

    expect(warnings).toEqual([{ message: 'nope' }]);
  });
});

describe('hasInitialization', () => {
  it('needs non-blank sql', () => {
    expect(hasInitialization(undefined)).toBe(false);
    expect(hasInitialization(init(' '))).toBe(false);
    expect(
      hasInitialization({
        onError: 'stop',
      } as unknown as IConnectionInitialization)
    ).toBe(false);
    expect(hasInitialization(init('SET a = 1'))).toBe(true);
  });
});

describe('initializationCacheKeyPart', () => {
  it('is empty without initialization', () => {
    expect(initializationCacheKeyPart(undefined)).toBe('');
    expect(initializationCacheKeyPart(init(''))).toBe('');
  });

  it('changes with sql or mode', () => {
    const base = initializationCacheKeyPart(init('A'));
    expect(base).toMatch(/^#init:[0-9a-f]{64}$/);
    expect(base).toBe(initializationCacheKeyPart(init('A')));
    expect(base).not.toBe(initializationCacheKeyPart(init('B')));
    expect(base).not.toBe(
      initializationCacheKeyPart(init('A', EInitializationErrorMode.Ignore))
    );
  });
});

describe('withInitializationPool', () => {
  it('returns the pool unchanged without initialization', () => {
    const pool = { min: 1, max: 2 };
    expect(
      withInitializationPool(pool, undefined, vi.fn(), vi.fn(), vi.fn())
    ).toBe(pool);
  });

  it('afterCreate runs the sql on the raw connection and hands it back', async () => {
    const conn = { id: 1 };
    const execute = vi.fn().mockResolvedValue(undefined);
    const pool = withInitializationPool(
      { min: 1, max: 1 },
      init('A'),
      execute,
      vi.fn(),
      vi.fn()
    );
    const done = vi.fn();

    await pool.afterCreate!(conn, done);

    expect(execute).toHaveBeenCalledWith(conn, 'A');
    expect(done).toHaveBeenCalledWith(null, conn);
  });

  it('afterCreate passes the error to done in stop mode', async () => {
    const pool = withInitializationPool(
      { min: 1, max: 1 },
      init('A'),
      async () => {
        throw new Error('x');
      },
      vi.fn(),
      vi.fn()
    );
    const done = vi.fn();

    await pool.afterCreate!({}, done);

    expect(done.mock.calls[0][0]).toBeInstanceOf(ConnectionInitializationError);
  });

  it('afterCreate reports ignore-mode warnings', async () => {
    const onWarnings = vi.fn();
    const pool = withInitializationPool(
      { min: 1, max: 1 },
      init('A', EInitializationErrorMode.Ignore),
      async () => {
        throw new Error('x');
      },
      onWarnings,
      vi.fn()
    );
    const done = vi.fn();

    await pool.afterCreate!({}, done);

    expect(done.mock.calls[0][0]).toBeNull();
    expect(onWarnings).toHaveBeenCalledWith([{ message: 'x' }]);
  });

  it('closes the raw connection when stop mode fails, so it never leaks', async () => {
    const conn = { id: 'raw' };
    const close = vi.fn().mockResolvedValue(undefined);
    const pool = withInitializationPool(
      { min: 1, max: 1 },
      init('A'),
      async () => {
        throw new Error('x');
      },
      vi.fn(),
      close
    );
    const done = vi.fn();

    await pool.afterCreate!(conn, done);

    expect(close).toHaveBeenCalledWith(conn);
    expect(done.mock.calls[0][0]).toBeInstanceOf(ConnectionInitializationError);
  });

  it('still reports the init error when closing fails', async () => {
    const pool = withInitializationPool(
      { min: 1, max: 1 },
      init('A'),
      async () => {
        throw new Error('x');
      },
      vi.fn(),
      async () => {
        throw new Error('close failed');
      }
    );
    const done = vi.fn();

    await pool.afterCreate!({}, done);

    expect(done.mock.calls[0][0]).toBeInstanceOf(ConnectionInitializationError);
  });
});
