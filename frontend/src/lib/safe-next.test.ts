import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

describe('safeNext', () => {
  it.each(['/invite/abc', '/dashboard/family?x=1'])('keeps same-origin path %s', (value) => {
    expect(safeNext(value)).toBe(value);
  });

  it.each([null, '', 'https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)', 'invite/abc', '/\nfoo'])(
    'rejects %j',
    (value) => {
      expect(safeNext(value as string | null)).toBe('/dashboard');
    },
  );
});
