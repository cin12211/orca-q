import type { Knex } from 'knex';
import { createHash } from 'node:crypto';
import {
  EInitializationErrorMode,
  type IConnectionInitialization,
  type InitializationWarning,
} from '~/core/types/entities/connection.entity';

export type { InitializationWarning };

export const INITIALIZATION_ERROR_CODE = 'ORCAQ_INITIALIZATION_SQL_FAILED';

const MAX_STATEMENT_LENGTH = 200;

const truncate = (text: string) =>
  text.length > MAX_STATEMENT_LENGTH
    ? `${text.slice(0, MAX_STATEMENT_LENGTH)}…`
    : text;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** A statement of the connection's Initialization SQL failed (Stop mode). */
export class ConnectionInitializationError extends Error {
  readonly code = INITIALIZATION_ERROR_CODE;
  readonly statementIndex: number;
  readonly total: number;
  readonly statement: string;
  override readonly cause: unknown;

  constructor(params: {
    statementIndex: number;
    total: number;
    statement: string;
    cause: unknown;
  }) {
    super(
      `Initialization SQL failed at statement ${params.statementIndex} of ${params.total}: ${errorMessage(params.cause)}`
    );
    this.name = 'ConnectionInitializationError';
    this.statementIndex = params.statementIndex;
    this.total = params.total;
    this.statement = truncate(params.statement);
    this.cause = params.cause;
  }
}

/**
 * Runs the Initialization SQL statements in order on one session. Stop mode
 * throws on the first failure; Ignore mode logs and returns the failures.
 */
export async function runInitialization(
  init: IConnectionInitialization | undefined,
  execute: (sql: string) => Promise<unknown>
): Promise<InitializationWarning[]> {
  if (!init?.statements.length) return [];

  const warnings: InitializationWarning[] = [];
  const total = init.statements.length;

  for (const [i, statement] of init.statements.entries()) {
    try {
      await execute(statement);
    } catch (error) {
      if (init.onError !== EInitializationErrorMode.Ignore) {
        throw new ConnectionInitializationError({
          statementIndex: i + 1,
          total,
          statement,
          cause: error,
        });
      }

      const warning = {
        statementIndex: i + 1,
        statement: truncate(statement),
        message: errorMessage(error),
      };
      console.warn(
        `[Initialization SQL] statement ${warning.statementIndex} of ${total} failed (ignored): ${warning.message}`
      );
      warnings.push(warning);
    }
  }

  return warnings;
}

/**
 * Adapter cache key suffix: two connections whose Initialization SQL differs
 * must never share a pool, or one tenant's session could serve another.
 */
export function initializationCacheKeyPart(
  init?: IConnectionInitialization
): string {
  if (!init?.statements.length) return '';

  const hash = createHash('sha256')
    .update([init.onError, ...init.statements].join('\0'))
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
  if (!init?.statements.length) return pool;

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
