import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { BudgetsService } from '../../application/use-cases/budgets.service';
import { BudgetsController } from './budgets.controller';
import { CategoriesController, TagsController } from './categories.controller';
import { buildWorld, H } from '../../test-utils/family-fixture';

const H2 = 'household-2';
const as = (userId: string) => ({ user: { userId } });

function setup() {
  const world = buildWorld();
  // multi-household user "multi": MEMBER in H, ADMIN in H2. kid (CHILD) in H. viewer: VIEWER in H.
  world.data.memberships.push(
    { userId: 'multi', householdId: H, role: 'MEMBER' },
    { userId: 'multi', householdId: H2, role: 'ADMIN' },
    { userId: 'viewer', householdId: H, role: 'VIEWER' },
  );
  world.data.budgets = [
    { id: 'b1', householdId: H, categoryId: 'cat', amount: 10 },
    { id: 'b2', householdId: H2, categoryId: 'cat', amount: 20 },
  ];
  world.data.tags = [
    { id: 't1', householdId: H, name: 'h1' },
    { id: 't2', householdId: H2, name: 'h2' },
  ];
  world.data.categories = [{ id: 'cat', name: 'Cat' }];
  const access = new AccessService(world.prisma);
  return {
    ...world,
    budgetsC: new BudgetsController(new BudgetsService(world.prisma), access) as any,
    catC: new CategoriesController(world.prisma, access) as any,
    tagsC: new TagsController(world.prisma, access) as any,
  };
}
const dto = { categoryId: 'cat', amount: 5, period: 'MONTHLY', startDate: '2026-01-01' };

describe('budgets/categories/tags honour X-Household-Id', () => {
  it('reads target the requested household for a multi-household user', async () => {
    const { budgetsC, tagsC } = setup();
    expect((await budgetsC.list(as('multi'), H)).map((b: any) => b.id)).toEqual(['b1']);
    expect((await budgetsC.list(as('multi'), H2)).map((b: any) => b.id)).toEqual(['b2']);
    expect((await tagsC.list(as('multi'), H2)).map((t: any) => t.id)).toEqual(['t2']);
    await expect(budgetsC.get('b2', as('multi'), H)).rejects.toBeInstanceOf(NotFoundException);
    expect((await budgetsC.getActive(as('multi'), H2))).toBeDefined();
  });

  it('writes target the requested household', async () => {
    const { budgetsC, tagsC, data } = setup();
    const created = await budgetsC.create(dto, as('multi'), H2);
    expect(created.householdId).toBe(H2);
    const tag = await tagsC.create({ name: 'x' }, as('multi'), H2);
    expect(tag.householdId).toBe(H2);
    await expect(budgetsC.update('b1', { amount: 1 }, as('multi'), H2)).rejects.toBeInstanceOf(NotFoundException);
    await expect(budgetsC.delete('b1', as('multi'), H2)).rejects.toBeInstanceOf(NotFoundException);
    expect(data.budgets!.find((b) => b.id === 'b1')!.amount).toBe(10);
  });

  it('rejects missing, blank, unknown and non-member headers with 404 on every endpoint', async () => {
    const { budgetsC, catC, tagsC } = setup();
    for (const h of [undefined, '  ', 'nope', H2]) {
      const u = as('bob'); // bob is only in H
      const calls = [
        budgetsC.list(u, h), budgetsC.getActive(u, h), budgetsC.get('b1', u, h),
        budgetsC.suggestion(u, h, 'cat', 'MONTHLY', '2026-12-01'),
        budgetsC.create(dto, u, h),
        budgetsC.update('b1', {}, u, h), budgetsC.delete('b1', u, h),
        catC.list(u, h), catC.create({ name: 'n' }, u, h), tagsC.list(u, h), tagsC.create({ name: 'n' }, u, h),
      ];
      for (const c of calls) await expect(c).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('MEMBER may read and write', async () => {
    const { budgetsC, catC, tagsC } = setup();
    const u = as('bob');
    await expect(budgetsC.create(dto, u, H)).resolves.toMatchObject({ householdId: H });
    await expect(budgetsC.update('b1', { amount: 3 }, u, H)).resolves.toMatchObject({ amount: 3 });
    await expect(tagsC.create({ name: 'n' }, u, H)).resolves.toMatchObject({ householdId: H });
    await expect(catC.create({ name: 'n' }, u, H)).resolves.toMatchObject({ name: 'n' });
    await expect(budgetsC.delete('b1', u, H)).resolves.toBeDefined();
  });

  it('suggests the previous month of visible spending and hides another account', async () => {
    const { budgetsC, data } = setup();
    data.transactions.push(
      { id: 'nov-a', accountId: 'A', householdId: H, categoryId: 'cat', amount: -42.5, date: new Date(2026, 10, 15) },
      { id: 'nov-b', accountId: 'B', householdId: H, categoryId: 'cat', amount: -100, date: new Date(2026, 10, 16) },
      { id: 'income', accountId: 'A', householdId: H, categoryId: 'cat', amount: 20, date: new Date(2026, 10, 17) },
      { id: 'dec', accountId: 'A', householdId: H, categoryId: 'cat', amount: -9, date: new Date(2026, 11, 2) },
    );

    await expect(budgetsC.suggestion(as('bob'), H, 'cat', 'MONTHLY', '2026-12-01')).resolves.toMatchObject({
      amount: 42.5, from: '2026-11-01', to: '2026-11-30', label: 'Dépensé en novembre 2026',
    });
    await expect(budgetsC.suggestion(as('alice'), H, 'cat', 'MONTHLY', '2026-12-01')).resolves.toMatchObject({
      amount: 142.5,
    });
  });

  it.each(['kid', 'viewer'])('%s may read but every mutation is 404 and changes nothing', async (who) => {
    const { budgetsC, catC, tagsC, data } = setup();
    const u = as(who);
    const before = JSON.stringify([data.budgets, data.tags, data.categories]);
    await expect(budgetsC.list(u, H)).resolves.toHaveLength(1);
    await expect(budgetsC.get('b1', u, H)).resolves.toMatchObject({ id: 'b1' });
    await expect(tagsC.list(u, H)).resolves.toHaveLength(1);
    await expect(catC.list(u, H)).resolves.toHaveLength(1);
    await expect(budgetsC.create(dto, u, H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(budgetsC.update('b1', { amount: 1 }, u, H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(budgetsC.delete('b1', u, H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(tagsC.create({ name: 'n' }, u, H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(catC.create({ name: 'n' }, u, H)).rejects.toBeInstanceOf(NotFoundException);
    expect(JSON.stringify([data.budgets, data.tags, data.categories])).toBe(before);
  });
});
