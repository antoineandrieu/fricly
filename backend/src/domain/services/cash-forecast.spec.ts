import { cashForecast } from './cash-forecast';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('cash forecast', () => {
  const rent = {
    label: 'Loyer',
    cadence: 'monthly' as const,
    currency: 'EUR',
    amount: 980,
    direction: 'out' as const,
    nextDate: day('2026-03-15'),
  };

  it('projects each day and names the first overdraft', () => {
    const [forecast] = cashForecast([{ balance: 500, currency: 'EUR', type: 'CURRENT' }], [rent], day('2026-03-01'));

    expect(forecast.days).toHaveLength(31);
    expect(forecast.days[0]).toMatchObject({ date: '2026-03-01', balance: 500, movements: [] });
    expect(forecast.days[14]).toMatchObject({
      date: '2026-03-15',
      balance: -480,
      movements: [{ label: 'Loyer', amount: -980 }],
    });
    expect(forecast.shortfallDate).toBe('2026-03-15');
    expect(forecast.endBalance).toBe(-480);
    expect(forecast.lowestBalance).toBe(-480);
  });

  it('keeps the overdraft date when a later salary refills the account', () => {
    const [forecast] = cashForecast(
      [{ balance: 500, currency: 'EUR', type: 'CURRENT' }],
      [rent, { label: 'Salaire', cadence: 'monthly', currency: 'EUR', amount: 2000, direction: 'in', nextDate: day('2026-03-28') }],
      day('2026-03-01'),
    );

    expect(forecast.shortfallDate).toBe('2026-03-15');
    expect(forecast.lowestBalance).toBe(-480);
    expect(forecast.endBalance).toBe(1520);
    expect(forecast.days[27].movements).toEqual([{ label: 'Salaire', amount: 2000 }]);
  });

  it('places an overdue charge on today and repeats a weekly one', () => {
    const [forecast] = cashForecast(
      [{ balance: 100, currency: 'EUR', type: 'CURRENT' }],
      [{ label: 'Kiosque', cadence: 'weekly', currency: 'EUR', amount: 10, direction: 'out', nextDate: day('2026-03-16') }],
      day('2026-03-20'),
    );

    expect(forecast.days.find((item) => item.date === '2026-03-20')?.balance).toBe(90);
    expect(forecast.days.find((item) => item.date === '2026-03-23')?.balance).toBe(80);
    expect(forecast.days.find((item) => item.date === '2026-03-30')?.balance).toBe(70);
    expect(forecast.endBalance).toBe(70);
    expect(forecast.shortfallDate).toBeNull();
  });

  it('ignores savings, investments and credit cards, and separates currencies', () => {
    const forecasts = cashForecast(
      [
        { balance: 40, currency: 'EUR', type: 'CURRENT' },
        { balance: 10000, currency: 'EUR', type: 'SAVINGS' },
        { balance: 8000, currency: 'EUR', type: 'INVESTMENT' },
        { balance: -300, currency: 'EUR', type: 'CREDIT' },
        { balance: 5, currency: 'usd', type: 'CURRENT' },
      ],
      [
        rent,
        { label: 'Spotify', cadence: 'monthly', currency: 'USD', amount: 9.99, direction: 'out', nextDate: day('2026-03-04') },
      ],
      day('2026-03-01'),
    );

    expect(forecasts.map((item) => [item.currency, item.openingBalance, item.shortfallDate])).toEqual([
      ['EUR', 40, '2026-03-15'],
      ['USD', 5, '2026-03-04'],
    ]);
  });

  it('marks today when the current account is already overdrawn', () => {
    const [forecast] = cashForecast([{ balance: -20, currency: 'EUR', type: 'CURRENT' }], [], day('2026-03-10'));
    expect(forecast.shortfallDate).toBe('2026-03-10');
    expect(forecast.endBalance).toBe(-20);
  });

  it('returns nothing when there is no current account', () => {
    expect(cashForecast([{ balance: 10000, currency: 'EUR', type: 'SAVINGS' }], [rent], day('2026-03-01'))).toEqual([]);
  });
});
