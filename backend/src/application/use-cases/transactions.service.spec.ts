import { NotFoundException } from '@nestjs/common';
import { AccessService } from './access.service';
import { TransactionsService } from './transactions.service';
import { buildWorld, H } from '../../test-utils/family-fixture';

function setup() {
  const world = buildWorld();
  const access = new AccessService(world.prisma);
  const service = new TransactionsService(world.prisma, {} as any);
  const where = (userId: string) => access.accessibleAccountWhere(userId, H);
  return { ...world, service, where };
}

const ids = (r: { transactions: any[] }) => r.transactions.map((t) => t.id).sort();

describe('TransactionsService account access', () => {
  it.each([
    ['owner', 'alice', ['tA', 'tB']],
    ['viewer', 'bob', ['tA']],
    ['unrelated member', 'carol', []],
    ['child owner', 'kid', ['tK']],
    ['guardian of a child', 'dad', ['tK']],
  ])('lists only accessible transactions for %s', async (_n, user, expected) => {
    const { service, where } = setup();
    const result = await service.list(where(user), {});
    expect(ids(result)).toEqual(expected);
    expect(result.total).toBe(expected.length);
  });

  it('denies a guardian link pointing at an adult member', async () => {
    const { service, where } = setup();
    await expect(service.getById('tE', where('dad'))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('paginates after filtering', async () => {
    const { service, where } = setup();
    const page = await service.list(where('alice'), { limit: 1, offset: 1 });
    expect(page.transactions).toHaveLength(1);
    expect(page.total).toBe(2);
  });

  it('returns 404 when filtering by a hidden account', async () => {
    const { service, where } = setup();
    await expect(service.list(where('bob'), { accountId: 'B' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 404 for hidden transaction detail but serves visible ones', async () => {
    const { service, where } = setup();
    await expect(service.getById('tB', where('bob'))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getById('tA', where('bob'))).resolves.toMatchObject({ id: 'tA' });
  });

  it('hides mutations on inaccessible transactions and leaves data untouched', async () => {
    const { service, where, data } = setup();
    const w = where('carol');
    await expect(service.updateCategory('tA', 'cat', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete('tA', w)).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions.map((t) => t.id)).toContain('tA');
  });

  it('lets an accessible user mutate and delete a manual transaction', async () => {
    const { service, where, data } = setup();
    await service.updateCategory('tA', 'cat-1', where('bob'));
    expect(data.transactions.find((t) => t.id === 'tA')!.categoryId).toBe('cat-1');
    await service.delete('tA', where('alice'));
    expect(data.transactions.find((t) => t.id === 'tA')).toBeUndefined();
  });

  it('creates manual transactions only on accessible accounts', async () => {
    const { service, where, data } = setup();
    const dto = { accountId: 'B', amount: -1, description: 'x', date: '2026-01-01' };
    await expect(service.createManual(dto, where('bob'))).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions.some((t) => t.description === 'x')).toBe(false);
    await service.createManual(dto, where('alice'));
    expect(data.transactions.find((t) => t.description === 'x')).toMatchObject({ accountId: 'B', householdId: H });
  });
});
