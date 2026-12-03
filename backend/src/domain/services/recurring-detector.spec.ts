import { recurringExpenses, recurringIncomes } from './recurring-detector';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function monthly(merchant: string, amount: number, dates: string[], extra: Record<string, unknown> = {}) {
  return dates.map((iso, index) => ({
    id: `${merchant}-${index}`,
    amount,
    date: day(iso),
    currency: 'EUR',
    merchantName: merchant,
    accountType: 'CURRENT',
    ...extra,
  }));
}

describe('recurring expenses', () => {
  const today = day('2026-03-20');

  it('detects a monthly subscription and its next due date', () => {
    const report = recurringExpenses(monthly('Netflix', -15.99, ['2026-01-15', '2026-02-15', '2026-03-15']), today);

    expect(report.series).toEqual([
      expect.objectContaining({
        label: 'Netflix',
        cadence: 'monthly',
        amount: 15.99,
        monthlyAmount: 15.99,
        annualAmount: 191.88,
        count: 3,
        lastDate: day('2026-03-15'),
        nextDate: day('2026-04-15'),
        previousAmount: null,
      }),
    ]);
    expect(report.totals).toEqual([{ currency: 'EUR', monthlyTotal: 15.99, annualTotal: 191.88 }]);
    expect(report.agenda.map((item) => item.date.toISOString().slice(0, 10))).toEqual([
      '2026-04-15', '2026-05-15', '2026-06-15', '2026-07-15', '2026-08-15', '2026-09-15',
      '2026-10-15', '2026-11-15', '2026-12-15', '2027-01-15', '2027-02-15', '2027-03-15',
    ]);
    expect(report.agenda[0]).toMatchObject({ label: 'Netflix', amount: -15.99, direction: 'out' });
  });

  it('keeps a modest price change and uses the latest amount', () => {
    const charges = monthly('Spotify', -13.99, ['2026-01-04', '2026-02-04', '2026-03-04']);
    charges[2].amount = -15.99;
    const report = recurringExpenses(charges, today);
    expect(report.series[0]).toMatchObject({ amount: 15.99, annualAmount: 191.88, previousAmount: 13.99 });
  });

  it('groups a bank label with the merchant name and ignores a same-day duplicate', () => {
    const report = recurringExpenses([
      ...monthly('NETFLIX', -15.99, ['2026-01-15', '2026-03-15']),
      { id: 'prlv', amount: -15.99, date: day('2026-02-15'), currency: 'EUR', description: 'PRLV Netflix', accountType: 'CURRENT' },
      { id: 'dup', amount: -15.99, date: day('2026-02-15'), currency: 'EUR', merchantName: 'Netflix', accountType: 'CURRENT' },
    ], today);
    expect(report.series).toHaveLength(1);
    expect(report.series[0].count).toBe(3);
    expect(report.series[0].label).toBe('NETFLIX');
  });

  it('rejects irregular amounts, irregular timing, and fewer than three charges', () => {
    expect(recurringExpenses(monthly('Carrefour', -40, ['2026-01-02', '2026-02-02', '2026-03-02']).map((tx, i) => ({ ...tx, amount: [-40, -80, -12][i] })), today).series).toEqual([]);
    expect(recurringExpenses(monthly('Netflix', -15.99, ['2026-01-02', '2026-01-20', '2026-03-18']), today).series).toEqual([]);
    expect(recurringExpenses(monthly('Netflix', -15.99, ['2026-02-15', '2026-03-15']), today).series).toEqual([]);
  });

  it('ignores income, savings transfers, and savings or investment accounts', () => {
    const report = recurringExpenses([
      ...monthly('Salaire', 4200, ['2026-01-28', '2026-02-28', '2026-03-28']),
      ...monthly('Livret A', -200, ['2026-01-12', '2026-02-12', '2026-03-12'], { description: 'Virement vers Livret A' }),
      ...monthly('Pel', -50, ['2026-01-12', '2026-02-12', '2026-03-12'], { accountType: 'SAVINGS' }),
      ...monthly('PEA', -100, ['2026-01-12', '2026-02-12', '2026-03-12'], { accountType: 'INVESTMENT' }),
    ], today);
    expect(report.series).toEqual([]);
  });

  it('drops a subscription that has stopped', () => {
    const report = recurringExpenses(monthly('Salle', -30, ['2025-01-10', '2025-02-10', '2025-03-10']), today);
    expect(report.series).toEqual([]);
  });

  it('detects weekly, quarterly and yearly charges', () => {
    const report = recurringExpenses([
      ...monthly('Kiosque', -9.99, ['2026-03-01', '2026-03-08', '2026-03-15']),
      ...monthly('Impôts', -300, ['2025-06-01', '2025-09-01', '2025-12-01']),
      ...monthly('Assurance', -120, ['2024-03-01', '2025-03-01', '2026-03-01']),
    ], today);

    expect(report.series.map((item) => [item.label, item.cadence, item.annualAmount, item.nextDate.toISOString().slice(0, 10)])).toEqual([
      ['Impôts', 'quarterly', 1200, '2026-03-01'],
      ['Kiosque', 'weekly', 519.48, '2026-03-22'],
      ['Assurance', 'yearly', 120, '2027-03-01'],
    ]);
    expect(report.agenda.find((item) => item.label === 'Impôts')?.date).toEqual(day('2026-06-01'));
    expect(report.agenda.filter((item) => item.label === 'Kiosque').length).toBeGreaterThan(50);
    expect(report.agenda.some((item) => item.label === 'Assurance' && item.date.toISOString().startsWith('2027-03-01'))).toBe(true);
  });

  it('does not add euros and dollars together', () => {
    const usd = monthly('Spotify', -9.99, ['2026-01-04', '2026-02-04', '2026-03-04'], { currency: 'USD' });
    const report = recurringExpenses([
      ...monthly('Netflix', -15.99, ['2026-01-15', '2026-02-15', '2026-03-15']),
      ...usd,
    ], today);
    expect(report.totals).toEqual([
      { currency: 'EUR', monthlyTotal: 15.99, annualTotal: 191.88 },
      { currency: 'USD', monthlyTotal: 9.99, annualTotal: 119.88 },
    ]);
  });

  it('detects a monthly salary without treating it as an expense', () => {
    const dates = ['2026-01-28', '2026-02-28', '2026-03-28'];
    const salary = monthly('Salaire', 4200, dates);
    expect(recurringExpenses(salary, day('2026-04-02')).series).toEqual([]);
    const incomes = recurringIncomes(salary, day('2026-04-02'));
    expect(incomes.series[0]).toMatchObject({
      label: 'Salaire',
      cadence: 'monthly',
      amount: 4200,
      nextDate: day('2026-04-28'),
    });
    expect(incomes.unusual).toEqual([]);
  });

  it('keeps a subscription when the latest charge breaks the price and flags that charge', () => {
    const charges = monthly('Netflix', -15.99, ['2026-01-15', '2026-02-15', '2026-03-15']);
    charges.push({ ...charges[0], id: 'spike', amount: -49.99, date: day('2026-03-18') });
    const report = recurringExpenses(charges, today);

    expect(report.series[0]).toMatchObject({ amount: 15.99, count: 3, previousAmount: null });
    expect(report.unusual).toEqual([
      expect.objectContaining({ id: 'spike', label: 'Netflix', amount: -49.99, usualAmount: 15.99 }),
    ]);
  });

  it('does not flag a price break older than 45 days', () => {
    const charges = monthly('Netflix', -15.99, ['2026-01-15', '2026-02-15', '2026-03-15']);
    charges.push({ ...charges[0], id: 'old', amount: -49.99, date: day('2025-12-15') });
    expect(recurringExpenses(charges, today).unusual).toEqual([]);
  });

  it('flags a recent debit that is large against ordinary spending', () => {
    const ordinary = ['Cafe', 'Boulangerie', 'Pharmacie'].map((name, index) => ({
      id: name,
      amount: -20,
      date: day(`2026-03-0${index + 1}`),
      currency: 'EUR',
      merchantName: name,
      accountType: 'CURRENT',
    }));
    const report = recurringExpenses([
      ...ordinary,
      { id: 'vetements', amount: -250, date: day('2026-03-10'), currency: 'EUR', merchantName: 'Vêtements', accountType: 'CURRENT' },
    ], today);

    expect(report.series).toEqual([]);
    expect(report.unusual).toEqual([
      expect.objectContaining({ id: 'vetements', amount: -250, usualAmount: null }),
    ]);
  });

  it('includes a credit-card subscription', () => {
    const report = recurringExpenses(monthly('Basic Fit', -29.99, ['2026-01-03', '2026-02-03', '2026-03-03'], { accountType: 'CREDIT' }), today);
    expect(report.series[0]).toMatchObject({ cadence: 'monthly', amount: 29.99 });
  });
});
