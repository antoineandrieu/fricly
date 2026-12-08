import { AccessService } from './access.service';
import { InsightsService } from './insights.service';
import { BudgetCalculatorService } from '../../domain/services/budget-calculator.service';
import { InsightGeneratorService } from '../../domain/services/insight-generator.service';
import { buildWorld, H } from '../../test-utils/family-fixture';

function setup() {
  const world = buildWorld();
  const access = new AccessService(world.prisma);
  const service = new InsightsService(
    world.prisma,
    new BudgetCalculatorService(world.prisma),
    new InsightGeneratorService(world.prisma),
  );
  return { ...world, service, where: (u: string) => access.accessibleAccountWhere(u, H) };
}

describe('InsightsService account scoping', () => {
  it.each([
    ['owner', 'alice', 1200, 0, 110],
    ['viewer', 'bob', 1000, 0, 10],
    ['unrelated member', 'carol', 0, 0, 0],
    ['guardian', 'dad', 50, 0, 5],
    ['adult owner with guardian link', 'eve', 7, 1000, 0],
  ])('overview for %s only counts accessible accounts', async (_n, user, netWorth, income, expenses) => {
    const { service, where } = setup();
    const overview = await service.getOverview(where(user));
    expect(overview.netWorth).toBe(netWorth);
    expect(overview.monthlyIncome).toBe(income);
    expect(overview.monthlyExpenses).toBe(expenses);
    expect(overview.trends.at(-1)).toMatchObject({ income, expenses });
    const breakdownTotal = overview.categoryBreakdown.reduce((s, c) => s + c.amount, 0);
    expect(breakdownTotal).toBe(expenses);
  });

  it('trends exclude hidden accounts', async () => {
    const { service, where } = setup();
    const trends = await service.getTrends(where('carol'), 2);
    expect(trends.every((t) => t.income === 0 && t.expenses === 0)).toBe(true);
  });

  it('budget health spending is computed from accessible accounts only', async () => {
    const { service, where, data } = setup();
    data.budgets!.push({
      id: 'b1', householdId: H, isActive: true, categoryId: 'cat', amount: 50,
      startDate: new Date(2000, 0, 1), endDate: null, category: { name: 'Food' },
    });
    data.transactions.find((t) => t.id === 'tB')!.categoryId = 'cat';
    const bob = await service.getOverview(where('bob'));
    expect(bob.budgetHealth.totalSpent).toBe(0);
    const alice = await service.getOverview(where('alice'));
    expect(alice.budgetHealth.totalSpent).toBe(100);
  });

  it('anomalies and suggestions never use hidden spending', async () => {
    const { service, where, data } = setup();
    const lastMonth = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 10);
    data.transactions.push({ id: 'old', accountId: 'B', householdId: H, amount: -10, date: lastMonth, categoryId: 'cat' });
    data.transactions.find((t) => t.id === 'tB')!.categoryId = 'cat';
    data.categories!.push({ id: 'cat', name: 'Food' });
    expect((await service.getAnomalies(where('alice'))).length).toBe(1);
    expect(await service.getAnomalies(where('bob'))).toEqual([]);
    expect((await service.getSuggestions(where('bob'))).map((s) => s.title)).toEqual(['Great job!']);
  });

  it('builds a month snapshot from visible accounts only, including zero values and ISO trends', async () => {
    const { service, where, data } = setup();
    data.accounts.find((account) => account.id === 'A')!.currency = 'USD';
    data.transactions = [
      { id: 'feb-income', accountId: 'A', householdId: H, amount: 25, currency: 'USD', date: new Date('2026-02-10T12:00:00Z'), categoryId: null },
      { id: 'feb-expense', accountId: 'A', householdId: H, amount: -5, currency: 'USD', date: new Date('2026-02-12T12:00:00Z'), categoryId: null },
      { id: 'hidden', accountId: 'B', householdId: H, amount: -1000, currency: 'EUR', date: new Date('2026-02-13T12:00:00Z'), categoryId: null },
      { id: 'january', accountId: 'A', householdId: H, amount: -99, currency: 'USD', date: new Date('2026-01-31T12:00:00Z'), categoryId: null },
    ];

    const snapshot = await service.getDashboard(where('bob'), new Date('2026-02-01T00:00:00Z'));

    expect(snapshot.period).toBe('2026-02');
    expect(snapshot.balance).toMatchObject({ amount: 1000, currency: 'USD', asOf: null, stale: true });
    expect(snapshot.flows).toMatchObject({ income: 25, expenses: 5, currency: 'USD', unavailable: false });
    expect(snapshot.trends).toHaveLength(6);
    expect(snapshot.trends.at(-1)).toMatchObject({ month: '2026-02', income: 25, expenses: 5, currency: 'USD' });
    expect(snapshot.recentTransactions.map((transaction) => transaction.id)).toEqual(['feb-expense', 'feb-income', 'january']);
    expect(snapshot.availability).toMatchObject({ balance: 'available', flows: 'available' });
  });

  it('dates the balance from the oldest visible sync and ignores a hidden account', async () => {
    const { service, where, data } = setup();
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    data.accounts.find((account) => account.id === 'A')!.lastSyncAt = new Date(now - 2 * day);
    data.accounts.find((account) => account.id === 'B')!.lastSyncAt = new Date(now - 30 * day);

    const snapshot = await service.getDashboard(where('bob'), new Date('2026-02-01T00:00:00Z'));

    expect(snapshot.balance?.stale).toBe(false);
    expect(snapshot.balance?.asOf).toBe(new Date(now - 2 * day).toISOString());
  });

  it('keeps a stale balance and its date instead of hiding the amount', async () => {
    const { service, where, data } = setup();
    const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    data.accounts.find((account) => account.id === 'A')!.lastSyncAt = old;

    const snapshot = await service.getDashboard(where('bob'), new Date('2026-02-01T00:00:00Z'));

    expect(snapshot.balance).toMatchObject({ amount: 1000, asOf: old.toISOString(), stale: true });
    expect(snapshot.availability.balance).toBe('available');
  });

  it('keeps zero flows as values instead of marking them unavailable', async () => {
    const { service, where, data } = setup();
    data.transactions = [];

    const snapshot = await service.getDashboard(where('bob'), new Date('2026-02-01T00:00:00Z'));

    expect(snapshot.flows).toMatchObject({ income: 0, expenses: 0, unavailable: false });
  });
});
