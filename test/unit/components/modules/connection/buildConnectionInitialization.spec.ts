import { describe, expect, it } from 'vitest';
import { buildConnectionInitialization } from '~/components/modules/connection/utils';
import { EInitializationErrorMode } from '~/core/types/entities/connection.entity';

describe('buildConnectionInitialization', () => {
  it('returns undefined for blank or comment-only sql', () => {
    expect(
      buildConnectionInitialization('   ', EInitializationErrorMode.Stop)
    ).toBeUndefined();
    expect(
      buildConnectionInitialization(
        '-- todo\n/* later */',
        EInitializationErrorMode.Stop
      )
    ).toBeUndefined();
  });

  it('keeps the sql exactly as typed, without splitting it', () => {
    const sql = 'SET a = 1;\nDO $$ BEGIN PERFORM 1; END $$;\n';

    expect(
      buildConnectionInitialization(sql, EInitializationErrorMode.Ignore)
    ).toEqual({ sql, onError: 'ignore' });
  });
});
