import { describe, expect, it } from 'vitest';
import {
  buildConnectionInitialization,
  splitSqlStatements,
} from '~/components/base/code-editor/utils/splitSqlStatements';
import { DatabaseClientType } from '~/core/constants/database-client-type';
import { EInitializationErrorMode } from '~/core/types/entities/connection.entity';

describe('splitSqlStatements', () => {
  it('splits on semicolons and trims', () => {
    expect(
      splitSqlStatements(
        "SET app.user_id = '42';\n SET app.tenant_id = 'acme';",
        DatabaseClientType.POSTGRES
      )
    ).toEqual(["SET app.user_id = '42'", "SET app.tenant_id = 'acme'"]);
  });

  it('keeps semicolons inside strings and dollar quotes', () => {
    const sql = "SELECT 'a;b';\nDO $$ BEGIN PERFORM 1; END $$;";

    expect(splitSqlStatements(sql, DatabaseClientType.POSTGRES)).toEqual([
      "SELECT 'a;b'",
      'DO $$ BEGIN PERFORM 1; END $$',
    ]);
  });

  it('drops comment-only fragments', () => {
    expect(
      splitSqlStatements('-- todo\n/* x */', DatabaseClientType.POSTGRES)
    ).toEqual([]);
  });

  it('accepts a last statement without semicolon', () => {
    expect(
      splitSqlStatements('SET NAMES utf8mb4', DatabaseClientType.MYSQL)
    ).toEqual(['SET NAMES utf8mb4']);
  });

  it('ignores a comment line before a statement', () => {
    expect(
      splitSqlStatements(
        '-- tenant\nSET app.tenant_id = 1;',
        DatabaseClientType.POSTGRES
      )
    ).toEqual(['SET app.tenant_id = 1']);
  });
});

describe('splitSqlStatements — Oracle PL/SQL blocks', () => {
  it('keeps an anonymous block whole with its final semicolon', () => {
    expect(
      splitSqlStatements(
        "BEGIN DBMS_SESSION.SET_IDENTIFIER('acme'); END;",
        DatabaseClientType.ORACLE
      )
    ).toEqual(["BEGIN DBMS_SESSION.SET_IDENTIFIER('acme'); END;"]);
  });

  it('keeps a DECLARE block with nested IF and LOOP whole', () => {
    const block = [
      'DECLARE',
      '  v NUMBER := 1;',
      'BEGIN',
      '  IF v = 1 THEN',
      "    DBMS_SESSION.SET_CONTEXT('app_ctx', 'tenant', 'acme');",
      '  END IF;',
      '  FOR i IN 1..2 LOOP',
      '    NULL;',
      '  END LOOP;',
      'END;',
    ].join('\n');

    expect(splitSqlStatements(block, DatabaseClientType.ORACLE)).toEqual([
      block,
    ]);
  });

  it('splits plain statements around a block', () => {
    expect(
      splitSqlStatements(
        "ALTER SESSION SET TIME_ZONE = 'UTC';\nBEGIN NULL; END;\nALTER SESSION SET NLS_DATE_FORMAT = 'YYYY-MM-DD';",
        DatabaseClientType.ORACLE
      )
    ).toEqual([
      "ALTER SESSION SET TIME_ZONE = 'UTC'",
      'BEGIN NULL; END;',
      "ALTER SESSION SET NLS_DATE_FORMAT = 'YYYY-MM-DD'",
    ]);
  });

  it('keeps a nested BEGIN … END block inside the outer block', () => {
    const block = 'BEGIN BEGIN NULL; END; NULL; END;';

    expect(splitSqlStatements(block, DatabaseClientType.ORACLE)).toEqual([
      block,
    ]);
  });
});

describe('buildConnectionInitialization', () => {
  it('returns undefined for blank or comment-only sql', () => {
    expect(
      buildConnectionInitialization('  -- x ', EInitializationErrorMode.Stop)
    ).toBeUndefined();
    expect(
      buildConnectionInitialization('   ', EInitializationErrorMode.Stop)
    ).toBeUndefined();
  });

  it('keeps raw sql, statements and mode', () => {
    expect(
      buildConnectionInitialization(
        'SET a = 1; SET b = 2',
        EInitializationErrorMode.Ignore,
        DatabaseClientType.POSTGRES
      )
    ).toEqual({
      sql: 'SET a = 1; SET b = 2',
      statements: ['SET a = 1', 'SET b = 2'],
      onError: 'ignore',
    });
  });
});
