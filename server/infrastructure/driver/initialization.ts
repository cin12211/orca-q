import type { Knex } from 'knex';
import { createHash } from 'node:crypto';
import {
  EInitializationErrorMode,
  type IConnectionInitialization,
  type InitializationWarning,
} from '~/core/types/entities/connection.entity';

export type { InitializationWarning };

export const INITIALIZATION_ERROR_CODE = 'ORCAQ_INITIALIZATION_SQL_FAILED';

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** True when the connection has Initialization SQL to run. */
export const hasInitialization = (
  init?: IConnectionInitialization | null
): init is IConnectionInitialization =>
  typeof init?.sql === 'string' && init.sql.trim().length > 0;

/** The connection's Initialization SQL failed (Stop mode). */
export class ConnectionInitializationError extends Error {
  readonly code = INITIALIZATION_ERROR_CODE;
  override readonly cause: unknown;

  constructor(cause: unknown) {
    super(`Initialization SQL failed: ${errorMessage(cause)}`);
    this.name = 'ConnectionInitializationError';
    this.cause = cause;
  }
}

/**
 * Runs the Initialization SQL as one block on one session. Stop mode throws;
 * Ignore mode logs the failure and returns it as a warning.
 */
export async function runInitialization(
  init: IConnectionInitialization | undefined,
  execute: (sql: string) => Promise<unknown>
): Promise<InitializationWarning[]> {
  if (!hasInitialization(init)) return [];

  try {
    await execute(init.sql);
    return [];
  } catch (error) {
    if (init.onError !== EInitializationErrorMode.Ignore) {
      throw new ConnectionInitializationError(error);
    }

    const message = errorMessage(error);
    console.warn(`[Initialization SQL] failed (ignored): ${message}`);
    return [{ message }];
  }
}

/**
 * Adapter cache key suffix: two connections whose Initialization SQL differs
 * must never share a pool, or one tenant's session could serve another.
 */
export function initializationCacheKeyPart(
  init?: IConnectionInitialization
): string {
  if (!hasInitialization(init)) return '';

  const hash = createHash('sha256')
    .update(`${init.onError}\0${init.sql}`)
    .digest('hex');

  return `#init:${hash}`;
}

/**
 * Adds a knex `afterCreate` hook that runs the Initialization SQL on every new
 * physical session before the pool hands it out.
 */
export function withInitializationPool(
  pool: Knex.PoolConfig,
  init: IConnectionInitialization | undefined,
  execute: (connection: any, sql: string) => Promise<unknown>,
  onWarnings: (warnings: InitializationWarning[]) => void,
  close: (connection: any) => Promise<unknown> | void
): Knex.PoolConfig {
  if (!hasInitialization(init)) return pool;

  return {
    ...pool,
    afterCreate: async (
      connection: any,
      done: (error: Error | null, connection: any) => void
    ) => {
      try {
        onWarnings(
          await runInitialization(init, sql => execute(connection, sql))
        );
        done(null, connection);
      } catch (error) {
        // knex never hands a connection whose afterCreate failed to the pool,
        // so the pool cannot destroy it: close it here or the session leaks.
        try {
          await close(connection);
        } catch (closeError) {
          console.warn(
            '[Initialization SQL] failed to close a session after its init failed',
            closeError
          );
        }
        done(error as Error, connection);
      }
    },
  };
}
