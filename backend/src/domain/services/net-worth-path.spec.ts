import { netWorthPath } from './net-worth-path';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('net worth path', () => {
  const today = day('2026-04-10');

  it('rebuilds past months by removing later transactions and adds the monthly capacity afterwards', () => {
    const path = netWorthPath(
      [{ id: 'A', balance: 1000, type: 'CURRENT' }],
      [{ accountId: 'A', amount: -200, date: day('2026-03-15') }],
      [{ amount: 10000, kind: 'REAL_ESTATE', valuedAt: day('2026-03-01') }],
      100,
      today,
    );

    const balance = (month: string) => path.points.find((point) => point.month === month);
    expect(balance('2026-02')).toMatchObject({ balance: 1200, phase: 'past' });
    expect(balance('2026-03')).toMatchObject({ balance: 11000, phase: 'past' });
    expect(balance('2026-04')).toMatchObject({ balance: 11000, phase: 'now' });
    expect(balance('2026-05')).toMatchObject({ balance: 11100, phase: 'future' });
    expect(balance('2026-10')).toMatchObject({ balance: 11600, phase: 'future' });
    expect(path.pastChange).toBe(11000 - 1200);
    expect(path.futureChange).toBe(600);
  });

  it('treats a credit balance as debt and ignores another account', () => {
    const path = netWorthPath(
      [
        { id: 'A', balance: 1000, type: 'CURRENT' },
        { id: 'C', balance: 400, type: 'CREDIT' },
      ],
      [{ accountId: 'other', amount: -999, date: day('2026-03-01') }],
      [{ amount: 5000, kind: 'CREDIT', valuedAt: day('2026-04-01') }],
      0,
      today,
    );

    expect(path.points.find((point) => point.phase === 'now')?.balance).toBe(1000 - 400 - 5000);
    expect(path.points.find((point) => point.month === '2026-03')?.balance).toBe(1000 - 400);
    expect(path.futureChange).toBe(0);
  });

  it('keeps a real zero when nothing is owned', () => {
    const path = netWorthPath([], [], [], 0, today);
    expect(path.points.every((point) => point.balance === 0)).toBe(true);
    expect(path.pastChange).toBe(0);
    expect(path.futureChange).toBe(0);
  });
});
