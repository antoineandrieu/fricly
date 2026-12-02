import { describe, expect, it } from 'vitest';
import { formatMoney, formatMonth } from './format';

describe('financial formatters', () => {
  it('formats positive, negative and zero values in French with their actual currency', () => {
    expect(formatMoney(8420, 'EUR')).toMatch(/8[\s\u202f]420,00\s?€/);
    expect(formatMoney(-4.5, 'USD')).toMatch(/-4,50\s?\$US/);
    expect(formatMoney(0, 'EUR')).toMatch(/0,00\s?€/);
  });

  it('formats an ISO period in French', () => {
    expect(formatMonth('2026-12')).toMatch(/décembre 2026/i);
  });
});
