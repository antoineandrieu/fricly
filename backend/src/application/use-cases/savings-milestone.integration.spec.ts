import { PrismaClient } from '@prisma/client';
import { AccessService } from './access.service';
import { SavingsMilestoneService } from './savings-milestone.service';
import { TransactionsService } from './transactions.service';

const url = process.env.FRICLY_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite('savings milestone on PostgreSQL', () => {
  const prisma = new PrismaClient({ datasources: { db: { url: url ?? 'postgresql://unused' } } });
  afterAll(() => prisma.$disconnect());

  it('records one achievement for concurrent writes that cross the goal', async () => {
    const user = await prisma.user.create({ data: { email: `${Date.now()}@test.dev`, passwordHash: 'x', name: 'T' } });
    const household = await prisma.household.create({ data: { name: 'H', members: { create: { userId: user.id, role: 'ADMIN' } } } });
    const connection = await prisma.bankConnection.create({ data: { householdId: household.id, connectionId: `c${Date.now()}` } });
    const account = await prisma.account.create({ data: { bankConnectionId: connection.id, householdId: household.id, name: 'Courant', access: { create: { userId: user.id, role: 'OWNER' } } } });
    const goal = await prisma.savingsGoal.create({ data: { householdId: household.id, name: 'Voyage', targetAmount: 100 } });
    await prisma.transaction.create({ data: { accountId: account.id, householdId: household.id, externalId: 'seed', amount: -90, description: 'Virement livret', date: new Date() } });

    const access = new AccessService(prisma as any);
    const milestones = new SavingsMilestoneService(prisma as any, access);
    const service = new TransactionsService(prisma as any, {} as any, undefined, milestones);
    const where = access.accessibleAccountWhere(user.id, household.id);
    const add = () => service.createManual({ accountId: account.id, amount: -5, description: 'Virement livret', date: new Date().toISOString() }, where);

    await Promise.allSettled([add(), add()]);
    expect(await prisma.savingsAchievement.count({ where: { goalId: goal.id, viewerId: user.id } })).toBe(1);
    await add();
    expect(await prisma.savingsAchievement.count({ where: { goalId: goal.id } })).toBe(1);
  });
});
