import { describe, expect, it } from 'vitest';
import { chartDomain } from './chart-domain';

describe('chartDomain', () => {
  it('keeps a comparable scale when values fit', () => {
    expect(chartDomain([0, 100], [42, 99])).toEqual([0, 100]);
  });
  it('extends the scale rather than clipping new data', () => {
    expect(chartDomain([0, 100], [120])).toEqual([0, 120]);
  });
  it('starts a fresh scale for noncomparable data', () => {
    expect(chartDomain([0, 100], [20], false)).toEqual([0, 20]);
  });
});
