import { describe, expect, it } from 'vitest';
import {
  buildRedisPrefixPattern,
  buildRedisSearchPattern,
  escapeRedisGlob,
  groupRedisKeys,
  hasRedisGlobWildcard,
  toRedisFolderPrefix,
} from '~/core/helpers/redis-key-pattern';

describe('redis key patterns', () => {
  it('escapes every glob character so a key name matches literally', () => {
    expect(escapeRedisGlob('a*b?c[d]e\\f')).toBe('a\\*b\\?c\\[d\\]e\\\\f');
    expect(escapeRedisGlob('orders:2026')).toBe('orders:2026');
  });

  it('treats *, ? and [ as a glob the user typed on purpose', () => {
    expect(hasRedisGlobWildcard('user:*')).toBe(true);
    expect(hasRedisGlobWildcard('user:?')).toBe(true);
    expect(hasRedisGlobWildcard('user:[ab]')).toBe(true);
    expect(hasRedisGlobWildcard('user:]')).toBe(false);
  });

  it('builds a case-insensitive contains pattern for plain search text', () => {
    expect(buildRedisSearchPattern('')).toBe('*');
    expect(buildRedisSearchPattern('   ')).toBe('*');
    expect(buildRedisSearchPattern('Ab1')).toBe('*[aA][bB]1*');
    expect(buildRedisSearchPattern(' user ')).toBe('*[uU][sS][eE][rR]*');
    expect(buildRedisSearchPattern('a]b')).toBe('*[aA]\\][bB]*');
    expect(buildRedisSearchPattern('a\\b')).toBe('*[aA]\\\\[bB]*');
  });

  it('keeps non-ASCII letters literal instead of in a byte class', () => {
    expect(buildRedisSearchPattern('đơn')).toBe('*đơ[nN]*');
  });

  it('uses a typed glob as is', () => {
    expect(buildRedisSearchPattern('user:*:profile')).toBe('user:*:profile');
  });

  it('builds prefix patterns with the prefix escaped', () => {
    expect(buildRedisPrefixPattern('')).toBe('*');
    expect(buildRedisPrefixPattern('cache:[v1]:')).toBe('cache:\\[v1\\]:*');
    expect(toRedisFolderPrefix('a:b')).toBe('a:b:');
    expect(toRedisFolderPrefix(undefined)).toBe('');
  });

  it('groups keys into direct keys and child folders below a prefix', () => {
    const groups = groupRedisKeys(
      ['user:1', 'user:1:profile', 'user:2:profile', 'user:2:orders', 'other'],
      'user:'
    );

    expect(groups.directKeys).toEqual(['user:1']);
    expect([...groups.folders]).toEqual([
      ['user:1', 1],
      ['user:2', 2],
    ]);
  });

  it('keeps empty segments so a folder path is always the real key prefix', () => {
    const root = groupRedisKeys(['a::b', ':lead', 'a:'], '');

    expect(root.directKeys).toEqual([]);
    expect([...root.folders]).toEqual([
      ['a', 2],
      ['', 1],
    ]);

    const inA = groupRedisKeys(['a::b', 'a:'], 'a:');
    expect(inA.directKeys).toEqual(['a:']);
    expect([...inA.folders]).toEqual([['a:', 1]]);
  });
});
