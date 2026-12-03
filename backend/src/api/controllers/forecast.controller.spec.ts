import { NotFoundException } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { ForecastService } from '../../application/use-cases/forecast.service';
import { ForecastController } from './forecast.controller';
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
  current('A').balance = 10;
  current('A').currency = 'EUR';
  current('B').type = 'CURRENT';
  current('B').balance = 5000;
  current('B').currency = 'EUR';
  world.data.transactions.push(
    charge('n3', 'A', 'Netflix', 3, -15.99),
    charge('n2', 'A', 'Netflix', 2, -15.99),
    charge('n1', 'A', 'Netflix', 1, -15.99),
    charge('g3', 'B', 'Gym', 3, -49.99),
    charge('g2', 'B', 'Gym', 2, -49.99),
    charge('g1', 'B', 'Gym', 1, -49.99),
  );
  const access = new AccessService(world.prisma);
  return { forecastC: new ForecastController(new ForecastService(world.prisma), access) as any };
}

describe('ForecastController', () => {
  it('forecasts only the current accounts the caller can see', async () => {
    const { forecastC } = setup();
    const today = new Date();
    const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);

    const bob = await forecastC.get(as('bob'), H);
    expect(bob.forecasts).toHaveLength(1);
    expect(bob.forecasts[0].openingBalance).toBe(10);
    expect(bob.forecasts[0].shortfallDate).toEqual(expect.any(String));
    expect(bob.forecasts[0].endBalance).toBeLessThan(0);
    expect(bob.forecasts[0].days.at(-1).date).toBe(monthEnd);

    const alice = await forecastC.get(as('alice'), H);
    expect(alice.forecasts[0].openingBalance).toBe(5010);
    expect(alice.forecasts[0].shortfallDate).toBeNull();
    expect(alice.forecasts[0].endBalance).toBeGreaterThan(0);

    expect(bob.margins[0]).toMatchObject({
      currency: 'EUR',
      safeToSpend: bob.forecasts[0].lowestBalance,
      liquidBalance: 10,
    });
    expect(bob.margins[0].safeToSpend).toBeLessThan(0);
    expect(bob.margins[0].runwayMonths).toBe(0.6);
    expect(alice.margins[0].liquidBalance).toBe(5010);
    expect(alice.margins[0].safeToSpend).toBeGreaterThan(0);
  });

  it('rejects someone outside the household', async () => {
    const { forecastC } = setup();
    await expect(forecastC.get(as('outsider'), H)).rejects.toBeInstanceOf(NotFoundException);
  });
});
