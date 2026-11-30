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
});
