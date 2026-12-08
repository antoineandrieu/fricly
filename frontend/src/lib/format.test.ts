import { describe, expect, it } from 'vitest';
import { balanceFreshnessLabel, formatMoney, formatMonth, monthVerdict } from './format';

describe('financial formatters', () => {
  it('formats positive, negative and zero values in French with their actual currency', () => {
    expect(formatMoney(8420, 'EUR')).toMatch(/8[\s\u202f]420,00\s?€/);
    expect(formatMoney(-4.5, 'USD')).toMatch(/-4,50\s?\$US/);
    expect(formatMoney(0, 'EUR')).toMatch(/0,00\s?€/);
  });

  it('formats an ISO period in French', () => {
    expect(formatMonth('2026-12')).toMatch(/décembre 2026/i);
  });

  it('keeps an old sync date visible and names a missing one', () => {
    const asOf = new Date(2026, 10, 1, 12).toISOString();
    expect(balanceFreshnessLabel(asOf, true)).toBe('Synchronisation ancienne, mise à jour le 01/11/2026.');
    expect(balanceFreshnessLabel(asOf, false)).toBe('Mis à jour le 01/11/2026.');
    expect(balanceFreshnessLabel(null, true)).toBe('Pas encore synchronisé.');
    expect(balanceFreshnessLabel(null, false)).toBeNull();
  });

  it('answers whether the month is ahead, behind or even', () => {
    expect(monthVerdict(4850, 3275, 'EUR')).toMatch(/il reste 1[\s\u202f]575,00\s?€ après les dépenses/);
    expect(monthVerdict(0, 3275, 'EUR')).toMatch(/dépassent les revenus de 3[\s\u202f]275,00\s?€/);
    expect(monthVerdict(100, 100, 'EUR')).toBe('Ce mois-ci, les revenus couvrent exactement les dépenses.');
  });
});
