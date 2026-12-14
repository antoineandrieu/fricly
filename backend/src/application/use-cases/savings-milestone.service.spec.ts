import { SavingsMilestoneService } from './savings-milestone.service';

function setup(totals: number[]) {
  const createMany = jest.fn();
  let reads = 0;
  const db: any = {
    savingsGoal: { findUnique: async () => ({ id: 'g', targetAmount: 100 }) },
    householdMember: { findMany: async () => [{ userId: 'v' }] },
    transaction: { findMany: async () => [{ id: `t${reads}`, amount: totals[reads++], date: new Date(), description: 'Virement livret', merchantName: null, account: { type: 'CURRENT' } }].map((tx) => ({ ...tx, amount: -tx.amount })) },
    savingsAchievement: { createMany },
  };
  const prisma: any = { $transaction: async (fn: any) => fn(db) };
  return { createMany, service: new SavingsMilestoneService(prisma, { accessibleAccountWhere: () => ({}) } as any) };
}

it.each([[90, 100, 1], [100, 130, 0], [90, 90, 0], [120, 80, 0]])('compares %i to %i', async (before, after, count) => {
  const { createMany, service } = setup([before, after]);
  await service.capture('h', async () => 1);
  expect(createMany).toHaveBeenCalledTimes(count);
});

it('records nothing when the write rolls back', async () => {
  const { createMany, service } = setup([90, 100]);
  await expect(service.capture('h', async () => { throw new Error('fail'); })).rejects.toThrow('fail');
  expect(createMany).not.toHaveBeenCalled();
});
