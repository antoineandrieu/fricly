import { describe, expect, it } from 'vitest';
import { claimCelebration } from './celebration-receipt';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('claimCelebration', () => {
  it('plays once per achievement', () => {
    const store = memory();
    expect(claimCelebration('a', store)).toBe(true);
    expect(claimCelebration('a', store)).toBe(false);
    expect(claimCelebration('b', store)).toBe(true);
  });
  it('survives corrupted storage', () => {
    const store = memory();
    store.setItem('fricly.celebrated', '{oops');
    expect(claimCelebration('a', store)).toBe(true);
  });
});
