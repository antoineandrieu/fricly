import { NotFoundException } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { AssetsService } from '../../application/use-cases/assets.service';
import { AssetsController } from './assets.controller';
import { buildWorld, H } from '../../test-utils/family-fixture';

const as = (userId: string) => ({ user: { userId } });
const pea = { name: 'PEA', kind: 'PEA', amount: 15000, valuedAt: '2026-12-01' };

function setup() {
  const world = buildWorld();
  world.data.accounts.find((a) => a.id === 'A')!.name = 'Courant';
  world.data.accounts.find((a) => a.id === 'B')!.name = 'Livret';
  const access = new AccessService(world.prisma);
  return { ...world, assetsC: new AssetsController(new AssetsService(world.prisma), access) as any };
}

describe('AssetsController', () => {
  it('adds visible account balances and the same manual asset for every member', async () => {
    const { assetsC } = setup();
    const bob = await assetsC.get(as('bob'), H);
    expect(bob.accounts.map((account: any) => account.id)).toEqual(['A']);
    expect(bob.accountsTotal).toBe(1000);
    expect(bob.total).toBe(1000);
    expect(bob.history.points.find((point: { phase: string }) => point.phase === 'now').balance).toBe(1000);

    const created = await assetsC.create(pea, as('alice'), H);
    const alice = await assetsC.get(as('alice'), H);
    const bobAfter = await assetsC.get(as('bob'), H);
    expect(alice.accountsTotal).toBe(1200);
    expect(alice.assetsTotal).toBe(15000);
    expect(alice.total).toBe(16200);
    expect(bobAfter.total).toBe(16000);
    expect(bobAfter.assets.map((asset: any) => asset.id)).toEqual([created.id]);
  });

  it('subtracts a credit account and a manual credit from the total', async () => {
    const { assetsC, data } = setup();
    const loan = data.accounts.find((account) => account.id === 'B')!;
    loan.type = 'CREDIT';
    loan.balance = 400;
    loan.name = 'Prêt';

    const before = await assetsC.get(as('alice'), H);
    expect(before.accountsTotal).toBe(600);

    await assetsC.create({ name: 'Crédit immo', kind: 'CREDIT', amount: 5000, valuedAt: '2026-12-01' }, as('alice'), H);
    const alice = await assetsC.get(as('alice'), H);
    const bob = await assetsC.get(as('bob'), H);
    expect(alice.assetsTotal).toBe(-5000);
    expect(alice.total).toBe(-4400);
    expect(bob.accountsTotal).toBe(1000);
    expect(bob.total).toBe(-4000);
  });

  it('updates and deletes a household asset, and hides the household from outsiders', async () => {
    const { assetsC } = setup();
    await expect(assetsC.get(as('outsider'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(assetsC.create(pea, as('kid'), H)).rejects.toBeInstanceOf(NotFoundException);
    const created = await assetsC.create(pea, as('alice'), H);
    const updated = await assetsC.update(created.id, { ...pea, amount: 15100 }, as('bob'), H);
    expect(updated.amount).toBe(15100);
    await assetsC.remove(created.id, as('alice'), H);
    await expect(assetsC.remove(created.id, as('alice'), H)).rejects.toBeInstanceOf(NotFoundException);
  });
});