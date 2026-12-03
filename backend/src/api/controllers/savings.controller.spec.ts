import { NotFoundException } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { SavingsService } from '../../application/use-cases/savings.service';
import { SavingsController } from './savings.controller';
import { buildWorld, H } from '../../test-utils/family-fixture';

const as = (userId: string) => ({ user: { userId } });

function setup() {
  const world = buildWorld();
  world.data.accounts.find((a) => a.id === 'A')!.type = 'CURRENT';
  world.data.accounts.push({ id: 'S', householdId: H, name: 'Livret', type: 'SAVINGS' });
  world.data.access.push({ id: 'aS', accountId: 'S', userId: 'alice', role: 'OWNER' });
  world.data.transactions.push(
    { id: 'save', accountId: 'A', householdId: H, amount: -200, date: new Date('2026-10-12T10:00:00'), description: 'Virement vers Livret A', merchantName: 'Livret A' },
    { id: 'mirror', accountId: 'S', householdId: H, amount: 200, date: new Date('2026-10-12T18:00:00'), description: 'Virement' },
    { id: 'shop', accountId: 'A', householdId: H, amount: -86, date: new Date('2026-12-03'), description: 'Courses Carrefour', merchantName: 'Carrefour' },
  );
  const access = new AccessService(world.prisma);
  return { ...world, savingsC: new SavingsController(new SavingsService(world.prisma), access) as any };
}

describe('SavingsController', () => {
  it('counts a visible transfer once and hides the savings account the member cannot see', async () => {
    const { savingsC } = setup();
    const bob = await savingsC.get(as('bob'), H);
    expect(bob.saved).toBe(200);
    expect(bob.transfers.map((tx: any) => tx.id)).toEqual(['save']);

    const alice = await savingsC.get(as('alice'), H);
    expect(alice.saved).toBe(200);
    expect(alice.transfers.map((tx: any) => tx.id)).toEqual(['save']);
  });

  it('stores one goal per household and rejects a non-member', async () => {
    const { savingsC } = setup();
    await expect(savingsC.get(as('outsider'), H)).rejects.toBeInstanceOf(NotFoundException);
    const goal = await savingsC.save({ name: 'Livret A', targetAmount: 10000 }, as('alice'), H);
    expect(goal).toMatchObject({ householdId: H, name: 'Livret A', targetAmount: 10000 });
    await expect(savingsC.save({ name: 'PEL', targetAmount: 5000 }, as('alice'), H)).resolves.toMatchObject({ name: 'PEL', targetAmount: 5000 });
    await savingsC.remove(as('alice'), H);
    await expect(savingsC.remove(as('alice'), H)).rejects.toBeInstanceOf(NotFoundException);
  });
});
