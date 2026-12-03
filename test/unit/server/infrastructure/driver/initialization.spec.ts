import { describe, expect, it, vi } from 'vitest';
import {
  EInitializationErrorMode,
  type IConnectionInitialization,
} from '~/core/types/entities/connection.entity';
import {
  ConnectionInitializationError,
  initializationCacheKeyPart,
  runInitialization,
  withInitializationPool,
} from '~/server/infrastructure/driver/initialization';

const init = (
  statements: string[],
  onError: EInitializationErrorMode = EInitializationErrorMode.Stop
): IConnectionInitialization => ({
  sql: statements.join(';\n'),
  statements,
  onError,
});

describe('runInitialization', () => {
  it('runs statements in order', async () => {
    const seen: string[] = [];
    await runInitialization(init(['A', 'B']), async s => {
      seen.push(s);
    });
    expect(seen).toEqual(['A', 'B']);
  });

  it('does nothing without initialization', async () => {
    const execute = vi.fn();
    expect(await runInitialization(undefined, execute)).toEqual([]);
    expect(execute).not.toHaveBeenCalled();
  });

  it('stop mode throws ConnectionInitializationError with 1-based index and skips the rest', async () => {
    const seen: string[] = [];
    const run = runInitialization(init(['A', 'B', 'C']), async s => {
      seen.push(s);
      if (s === 'B') throw new Error('boom');
    });

    await expect(run).rejects.toBeInstanceOf(ConnectionInitializationError);
    await expect(run).rejects.toMatchObject({
      statementIndex: 2,
      total: 3,
      statement: 'B',
      message: 'Initialization SQL failed at statement 2 of 3: boom',
    });
    expect(seen).toEqual(['A', 'B']);
  });

  it('ignore mode continues and returns warnings', async () => {
    const seen: string[] = [];
    const warnings = await runInitialization(
      init(['A', 'B'], EInitializationErrorMode.Ignore),
      async s => {
        seen.push(s);
        if (s === 'A') throw new Error('nope');
      }
    );

    expect(seen).toEqual(['A', 'B']);
    expect(warnings).toEqual([
      { statementIndex: 1, statement: 'A', message: 'nope' },
    ]);
  });

  it('truncates long statements in the error', async () => {
    const long = `SET x = '${'a'.repeat(500)}'`;
    await expect(
      runInitialization(init([long]), async () => {
        throw new Error('bad');
      })
    ).rejects.toSatisfy(
      (e: ConnectionInitializationError) => e.statement.length <= 201
    );
  });
});

describe('initializationCacheKeyPart', () => {
  it('is empty without initialization', () => {
    expect(initializationCacheKeyPart(undefined)).toBe('');
  });

  it('changes with statements or mode', () => {
    const base = initializationCacheKeyPart(init(['A']));
    expect(base).toMatch(/^#init:[0-9a-f]{64}$/);
    expect(base).toBe(initializationCacheKeyPart(init(['A'])));
    expect(base).not.toBe(initializationCacheKeyPart(init(['B'])));
    expect(base).not.toBe(
      initializationCacheKeyPart(init(['A'], EInitializationErrorMode.Ignore))
    );
  });

  it('ignores the raw text when statements are equal', () => {
    expect(
      initializationCacheKeyPart({ ...init(['A']), sql: 'A;  -- c' })
    ).toBe(initializationCacheKeyPart(init(['A'])));
  });
});

describe('withInitializationPool', () => {
  it('returns the pool unchanged without initialization', () => {
    const pool = { min: 1, max: 2 };
    expect(
      withInitializationPool(pool, undefined, vi.fn(), vi.fn(), vi.fn())
    ).toBe(pool);
  });

  it('afterCreate runs statements on the raw connection and hands it back', async () => {
    const conn = { id: 1 };
    const execute = vi.fn().mockResolvedValue(undefined);
    const pool = withInitializationPool(
      { min: 1, max: 1 },
      init(['A']),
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
      init(['A']),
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
      init(['A'], EInitializationErrorMode.Ignore),
      async () => {
        throw new Error('x');
      },
      onWarnings,
      vi.fn()
    );
    const done = vi.fn();

    await pool.afterCreate!({}, done);

    expect(done.mock.calls[0][0]).toBeNull();
    expect(onWarnings).toHaveBeenCalledWith([
      { statementIndex: 1, statement: 'A', message: 'x' },
    ]);
  });

  it('closes the raw connection when stop mode fails, so it never leaks', async () => {
    const conn = { id: 'raw' };
    const close = vi.fn().mockResolvedValue(undefined);
    const pool = withInitializationPool(
      { min: 1, max: 1 },
      init(['A']),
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
      init(['A']),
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
