import { savedAmount, savingsMovements } from './savings-detector';

const day = (iso: string) => new Date(iso);

describe('savings detection', () => {
  it('counts a transfer whose label names a savings account', () => {
    const movements = savingsMovements([
      { id: 'rent', amount: -980, date: day('2026-11-02'), description: 'Loyer novembre', merchantName: 'SCI Les Tilleuls', accountType: 'CURRENT' },
      { id: 'save', amount: -200, date: day('2026-10-12'), description: 'Virement vers Livret A', merchantName: 'Livret A', accountType: 'CURRENT' },
    ]);

    expect(movements.map((tx) => tx.id)).toEqual(['save']);
    expect(savedAmount(movements)).toBe(200);
  });

  it('counts a credit on a savings account once when the current account shows the same transfer', () => {
    const movements = savingsMovements([
      { id: 'out', amount: -200, date: day('2026-10-12T10:00:00'), description: 'Virement vers Livret A', accountType: 'CURRENT' },
      { id: 'in', amount: 200, date: day('2026-10-12T18:00:00'), description: 'Virement', accountType: 'SAVINGS' },
      { id: 'withdraw', amount: -50, date: day('2026-11-01'), description: 'Retrait', accountType: 'SAVINGS' },
    ]);

    expect(movements.map((tx) => tx.id)).toEqual(['withdraw', 'out']);
    expect(savedAmount(movements)).toBe(150);
  });
});
