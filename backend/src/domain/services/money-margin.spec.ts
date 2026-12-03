import { moneyMargins } from './money-margin';

describe('money margin', () => {
  it('uses the lowest projected balance, even when a later salary refills the account', () => {
    const [margin] = moneyMargins(
      [{ balance: 500, currency: 'EUR', type: 'CURRENT' }],
      [{ currency: 'EUR', monthlyAmount: 980 }],
      [{ currency: 'EUR', lowestBalance: -480 }],
    );

    expect(margin.safeToSpend).toBe(-480);
    expect(margin.liquidBalance).toBe(500);
    expect(margin.monthlyCommitments).toBe(980);
    expect(margin.runwayMonths).toBe(0.5);
  });

  it('counts savings in the runway and ignores investments and credit', () => {
    const [margin] = moneyMargins(
      [
        { balance: 100, currency: 'EUR', type: 'CURRENT' },
        { balance: 1100, currency: 'EUR', type: 'SAVINGS' },
        { balance: 5000, currency: 'EUR', type: 'INVESTMENT' },
        { balance: 800, currency: 'EUR', type: 'CREDIT' },
      ],
      [{ currency: 'EUR', monthlyAmount: 400 }],
      [{ currency: 'EUR', lowestBalance: 100 }],
    );

    expect(margin.safeToSpend).toBe(100);
    expect(margin.liquidBalance).toBe(1200);
    expect(margin.runwayMonths).toBe(3);
  });

  it('leaves the runway unset when there is no recurring expense, and zero when there is no cash', () => {
    const [idle, empty] = moneyMargins(
      [
        { balance: 250, currency: 'EUR', type: 'CURRENT' },
        { balance: 0, currency: 'USD', type: 'CURRENT' },
      ],
      [{ currency: 'USD', monthlyAmount: 40 }],
      [
        { currency: 'EUR', lowestBalance: 250 },
        { currency: 'USD', lowestBalance: 0 },
      ],
    );

    expect(idle).toMatchObject({ currency: 'EUR', safeToSpend: 250, runwayMonths: null });
    expect(empty).toMatchObject({ currency: 'USD', safeToSpend: 0, liquidBalance: 0, runwayMonths: 0 });
  });

  it('reports runway from savings when no current account can host a forecast', () => {
    const [margin] = moneyMargins(
      [{ balance: 1200, currency: 'EUR', type: 'SAVINGS' }],
      [{ currency: 'EUR', monthlyAmount: 400 }],
      [],
    );

    expect(margin.safeToSpend).toBeNull();
    expect(margin.liquidBalance).toBe(1200);
    expect(margin.runwayMonths).toBe(3);
  });
});
