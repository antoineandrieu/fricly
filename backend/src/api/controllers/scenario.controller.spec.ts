import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { ScenarioService } from '../../application/use-cases/scenario.service';
import { ScenarioController } from './scenario.controller';
import { buildWorld, H } from '../../test-utils/family-fixture';

const as = (userId: string) => ({ user: { userId } });

function charge(id: string, accountId: string, merchantName: string, monthsBack: number, amount: number) {
  const now = new Date();
  return {
    id,
    accountId,
    householdId: H,
    amount,
    currency: 'EUR',
    merchantName,
    date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 15)),
  };
}

function setup() {
  const world = buildWorld();
  const current = (id: string) => world.data.accounts.find((account) => account.id === id)!;
  current('A').type = 'CURRENT';
  current('A').balance = 1000;
  current('A').currency = 'EUR';
  current('B').type = 'CURRENT';
  current('B').balance = 200;
  current('B').currency = 'EUR';
  world.data.accounts.push(
    { id: 'S', householdId: H, name: 'Livret', type: 'SAVINGS', balance: 5000, currency: 'EUR' },
    { id: 'I', householdId: H, name: 'PEA', type: 'INVESTMENT', balance: 9000, currency: 'EUR' },
    { id: 'C', householdId: H, name: 'Carte', type: 'CREDIT', balance: 400, currency: 'EUR' },
  );
  world.data.access.push(
    { id: 'aS', accountId: 'S', userId: 'alice', role: 'OWNER' },
    { id: 'aI', accountId: 'I', userId: 'alice', role: 'OWNER' },
    { id: 'aC', accountId: 'C', userId: 'alice', role: 'OWNER' },
  );
  world.data.transactions.push(
    charge('s3', 'A', 'Salaire', 3, 3000),
    charge('s2', 'A', 'Salaire', 2, 3000),
    charge('s1', 'A', 'Salaire', 1, 3000),
    charge('r3', 'B', 'Loyer', 3, -980),
    charge('r2', 'B', 'Loyer', 2, -980),
    charge('r1', 'B', 'Loyer', 1, -980),
  );
  const access = new AccessService(world.prisma);
  return {
    world,
    scenarioC: new ScenarioController(new ScenarioService(world.prisma), access) as any,
  };
}

describe('ScenarioController', () => {
  it('suggests only the recurring cash the caller can see, and a preview writes nothing', async () => {
    const { world, scenarioC } = setup();
    const before = world.data.transactions.length;

    const bob = await scenarioC.suggest(as('bob'), H);
    expect(bob.suggestions).toEqual([
      { currency: 'EUR', monthlyIncome: 3000, monthlyExpenses: null, currentSavings: 1000 },
    ]);

    const alice = await scenarioC.suggest(as('alice'), H);
    expect(alice.suggestions).toEqual([
      { currency: 'EUR', monthlyIncome: 3000, monthlyExpenses: 980, currentSavings: 6200 },
    ]);

    const preview = await scenarioC.preview(
      { monthlyIncome: 3000, monthlyExpenses: 2000, currentSavings: 5000, projectCost: 8000 },
      as('alice'),
      H,
    );
    expect(preview.monthlyCapacity).toBe(1000);
    expect(preview.withEnd).toBe(9000);
    expect(preview.shortfallMonth).toBe(0);
    expect(preview.independence).toEqual({ target: 600000, withoutMonths: 595, withMonths: 603 });
    expect(world.data.transactions).toHaveLength(before);
  });

  it('rejects an outsider and a negative amount', async () => {
    const { scenarioC } = setup();
    await expect(scenarioC.suggest(as('outsider'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(scenarioC.preview(
      { monthlyIncome: -1, monthlyExpenses: 0, currentSavings: 0, projectCost: 0 },
      as('alice'),
      H,
    )).rejects.toBeInstanceOf(BadRequestException);
  });
});
