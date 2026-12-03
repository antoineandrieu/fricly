import { NotFoundException } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { RecurringService } from '../../application/use-cases/recurring.service';
import { RecurringController } from './recurring.controller';
import { buildWorld, H } from '../../test-utils/family-fixture';

const as = (userId: string) => ({ user: { userId } });

function charge(id: string, accountId: string, merchantName: string, monthsBack: number) {
  const now = new Date();
  return {
    id,
    accountId,
    householdId: H,
    amount: merchantName === 'Netflix' ? -15.99 : -49.99,
    currency: 'EUR',
    merchantName,
    date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 15)),
  };
}

function setup() {
  const world = buildWorld();
  const today = new Date();
  world.data.transactions.push(
    charge('n3', 'A', 'Netflix', 3),
    charge('n2', 'A', 'Netflix', 2),
    charge('n1', 'A', 'Netflix', 1),
    charge('g3', 'B', 'Gym', 3),
    charge('g2', 'B', 'Gym', 2),
    charge('g1', 'B', 'Gym', 1),
    { id: 'spikeA', accountId: 'A', householdId: H, amount: -80, currency: 'EUR', merchantName: 'Netflix', date: today },
    { id: 'spikeB', accountId: 'B', householdId: H, amount: -200, currency: 'EUR', merchantName: 'Gym', date: today },
  );
  const access = new AccessService(world.prisma);
  return { recurringC: new RecurringController(new RecurringService(world.prisma), access) as any };
}

describe('RecurringController', () => {
  it('shows a shared subscription to a viewer and keeps a private one for the owner', async () => {
    const { recurringC } = setup();
    const bob = await recurringC.list(as('bob'), H);
    expect(bob.series.map((item: { label: string }) => item.label)).toEqual(['Netflix']);
    expect(bob.totals).toEqual([{ currency: 'EUR', monthlyTotal: 15.99, annualTotal: 191.88 }]);
    expect(bob.series[0].previousAmount).toBeNull();
    expect(bob.agenda.length).toBeGreaterThanOrEqual(11);
    expect(bob.agenda.every((item: { label: string }) => item.label === 'Netflix')).toBe(true);
    expect(bob.unusual.map((item: { label: string }) => item.label)).toEqual(['Netflix']);
    expect(bob.unusual[0].usualAmount).toBe(15.99);

    const alice = await recurringC.list(as('alice'), H);
    expect(alice.series.map((item: { label: string }) => item.label)).toEqual(['Gym', 'Netflix']);
    expect(alice.totals).toEqual([{ currency: 'EUR', monthlyTotal: 65.98, annualTotal: 791.76 }]);
    expect(alice.unusual.map((item: { label: string }) => item.label)).toEqual(['Gym', 'Netflix']);
  });

  it('rejects someone outside the household', async () => {
    const { recurringC } = setup();
    await expect(recurringC.list(as('outsider'), H)).rejects.toBeInstanceOf(NotFoundException);
  });
});
