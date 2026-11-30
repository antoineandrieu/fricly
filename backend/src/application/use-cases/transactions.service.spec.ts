import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AccessService } from './access.service';
import { TransactionsService } from './transactions.service';
import { buildWorld, H } from '../../test-utils/family-fixture';

function setup() {
  const world = buildWorld();
  const access = new AccessService(world.prisma);
  const service = new TransactionsService(world.prisma, {} as any);
  const where = (userId: string) => access.accessibleAccountWhere(userId, H);
  const owner = (userId: string) => access.ownerAccountWhere(userId, H);
  return { ...world, service, where, owner };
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
    const { service, owner, data } = setup();
    const w = owner('carol');
    await expect(service.updateCategory('tA', 'cat', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete('tA', w)).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions.map((t) => t.id)).toContain('tA');
  });

  it('viewers are strictly read-only: every transaction mutation is denied with 404', async () => {
    const { service, owner, data } = setup();
    const w = owner('bob'); // bob is VIEWER of A
    const before = JSON.stringify(data.transactions);
    await expect(service.createManual({ accountId: 'A', amount: -1, description: 'v', date: '2026-01-01' }, w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateCategory('tA', 'cat', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete('tA', w)).rejects.toBeInstanceOf(NotFoundException);
    expect(JSON.stringify(data.transactions)).toBe(before);
  });

  it('lets an owner mutate and delete a manual transaction', async () => {
    const { service, owner, data } = setup();
    await service.updateCategory('tA', 'cat-1', owner('alice'));
    expect(data.transactions.find((t) => t.id === 'tA')!.categoryId).toBe('cat-1');
    await service.delete('tA', owner('alice'));
    expect(data.transactions.find((t) => t.id === 'tA')).toBeUndefined();
  });

  it('lets a guardian mutate a CHILD-owned account but not an adult-owned one', async () => {
    const { service, owner } = setup();
    await expect(service.updateCategory('tK', 'c', owner('dad'))).resolves.toBeDefined();
    await expect(service.updateCategory('tE', 'c', owner('dad'))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects deleting a synced transaction with 400, not a 500', async () => {
    const { service, owner } = setup();
    await expect(service.delete('tK', owner('kid'))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates manual transactions only on owned accounts', async () => {
    const { service, owner, data } = setup();
    const dto = { accountId: 'B', amount: -1, description: 'x', date: '2026-01-01' };
    await expect(service.createManual(dto, owner('bob'))).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions.some((t) => t.description === 'x')).toBe(false);
    await service.createManual(dto, owner('alice'));
    expect(data.transactions.find((t) => t.description === 'x')).toMatchObject({ accountId: 'B', householdId: H });
  });
});
