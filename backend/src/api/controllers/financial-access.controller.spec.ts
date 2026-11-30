import 'reflect-metadata';
import { BadRequestException, ConflictException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { AccountsService } from '../../application/use-cases/accounts.service';
import { TransactionsService } from '../../application/use-cases/transactions.service';
import { InsightsService } from '../../application/use-cases/insights.service';
import { ConnectionsService } from '../../application/use-cases/connections.service';
import { BudgetCalculatorService } from '../../domain/services/budget-calculator.service';
import { InsightGeneratorService } from '../../domain/services/insight-generator.service';
import { AccountsController, GrantAccessDto, ChangeAccessDto } from './accounts.controller';
import { TransactionsController, CreateTransactionDto, UpdateCategoryDto } from './transactions.controller';
import { InsightsController } from './insights.controller';
import { ConnectionsController } from './connections.controller';
import { buildWorld, H } from '../../test-utils/family-fixture';

function setup() {
  const world = buildWorld();
  const access = new AccessService(world.prisma);
  const accounts = new AccountsService(world.prisma, access);
  const provider: any = {
    sync: jest.fn().mockResolvedValue({
      accounts: [
        { externalId: 'xa', name: 'A', currency: 'EUR', type: 'CURRENT', balance: 1 },
        { externalId: 'new', name: 'New', currency: 'EUR', type: 'CURRENT', balance: 2 },
      ],
      transactions: [],
    }),
  };
  return {
    ...world,
    provider,
    accountsC: new AccountsController(accounts, access) as any,
    txC: new TransactionsController(new TransactionsService(world.prisma, {} as any), access) as any,
    insC: new InsightsController(
      new InsightsService(world.prisma, new BudgetCalculatorService(world.prisma), new InsightGeneratorService(world.prisma)),
      access,
    ) as any,
    connC: new ConnectionsController(new ConnectionsService(world.prisma, provider, access), access) as any,
  };
}
const as = (userId: string) => ({ user: { userId } });

describe('financial controllers require an active household and account access', () => {
  it('rejects missing or foreign X-Household-Id with 404 on every financial controller', async () => {
    const { txC, insC, connC } = setup();
    for (const h of [undefined, '  ', 'household-2']) {
      await expect(txC.list(as('alice'), h)).rejects.toBeInstanceOf(NotFoundException);
      await expect(txC.get('tA', as('alice'), h)).rejects.toBeInstanceOf(NotFoundException);
      await expect(insC.overview(as('alice'), h)).rejects.toBeInstanceOf(NotFoundException);
      await expect(connC.list(as('alice'), h)).rejects.toBeInstanceOf(NotFoundException);
      await expect(connC.sync('c1', as('alice'), h)).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('transactions: viewer reads shared, 404 on private', async () => {
    const { txC } = setup();
    expect((await txC.list(as('bob'), H)).transactions.map((t: any) => t.id)).toEqual(['tA']);
    await expect(txC.get('tB', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(txC.delete('tB', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(txC.updateCategory('tB', { categoryId: null }, as('carol'), H)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('insights: unrelated member sees empty aggregates', async () => {
    const { insC } = setup();
    const o = await insC.overview(as('carol'), H);
    expect(o).toMatchObject({ netWorth: 0, monthlyIncome: 0, monthlyExpenses: 0 });
    expect(await insC.anomalies(as('carol'), H)).toEqual([]);
  });

  it('connections: list/get/disconnect are scoped to accessible accounts', async () => {
    const { connC, data } = setup();
    expect((await connC.list(as('bob'), H)).map((c: any) => c.id)).toEqual(['c1']);
    expect((await connC.get('c1', as('bob'), H)).accounts.map((a: any) => a.id)).toEqual(['A']);
    await expect(connC.get('c2', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(connC.disconnect('c1', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(data.accounts.map((a) => a.id)).toContain('A');
  });
});

describe('connection sync authorization', () => {
  it.each([
    ['viewer', 'bob', 'c1'],
    ['unrelated member', 'carol', 'c1'],
    ['guardian link to adult', 'dad', 'c3'],
  ])('%s cannot sync (404, provider untouched)', async (_n, user, conn) => {
    const { connC, provider } = setup();
    await expect(connC.sync(conn, as(user), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(provider.sync).not.toHaveBeenCalled();
  });

  it.each([
    ['owner', 'alice', 'c1'],
    ['child owner', 'kid', 'c2'],
    ['guardian of child owner', 'dad', 'c2'],
  ])('%s can sync', async (_n, user, conn) => {
    const { connC } = setup();
    await expect(connC.sync(conn, as(user), H)).resolves.toMatchObject({ status: 'synced' });
  });

  it('resync never creates, overwrites or expands ACL rows on existing accounts', async () => {
    const { connC, data } = setup();
    const before = JSON.stringify(data.access.filter((x) => x.accountId === 'A'));
    await connC.sync('c1', as('alice'), H);
    await connC.sync('c1', as('alice'), H);
    expect(JSON.stringify(data.access.filter((x) => x.accountId === 'A'))).toBe(before);
  });

  it('a newly discovered account gets exactly one OWNER row for the initiator', async () => {
    const { connC, data } = setup();
    await connC.sync('c1', as('alice'), H);
    await connC.sync('c1', as('alice'), H);
    const fresh = data.accounts.find((a) => a.externalId === 'new')!;
    expect(data.access.filter((x) => x.accountId === fresh.id)).toEqual([
      expect.objectContaining({ userId: 'alice', role: 'OWNER' }),
    ]);
  });

  it('a guardian syncing a child connection becomes owner of new accounts only for themselves, not of existing ones', async () => {
    const { connC, data } = setup();
    await connC.sync('c2', as('dad'), H);
    expect(data.access.filter((x) => x.accountId === 'K')).toHaveLength(1);
  });
});

describe('owner-only access mutation routes', () => {
  const rolesOf = (data: any, accountId: string) =>
    Object.fromEntries(data.access.filter((x: any) => x.accountId === accountId).map((x: any) => [x.userId, x.role]));

  it('owner grants viewer then promotes to owner', async () => {
    const { accountsC, data } = setup();
    await accountsC.grant('B', { userId: 'carol', role: 'VIEWER' }, as('alice'), H);
    expect(rolesOf(data, 'B')).toEqual({ alice: 'OWNER', carol: 'VIEWER' });
    await accountsC.change('B', 'carol', { role: 'OWNER' }, as('alice'), H);
    expect(rolesOf(data, 'B')).toEqual({ alice: 'OWNER', carol: 'OWNER' });
  });

  it('viewer, unrelated member and adult-owner guardian link cannot mutate sharing (404)', async () => {
    const { accountsC, data } = setup();
    const before = JSON.stringify(data.access);
    await expect(accountsC.grant('A', { userId: 'carol', role: 'VIEWER' }, as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(accountsC.change('A', 'bob', { role: 'OWNER' }, as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(accountsC.revoke('A', 'alice', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(accountsC.grant('B', { userId: 'carol', role: 'VIEWER' }, as('carol'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(accountsC.grant('E', { userId: 'dad', role: 'OWNER' }, as('dad'), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(JSON.stringify(data.access)).toBe(before);
  });

  it('guardian can share a CHILD-owned account', async () => {
    const { accountsC, data } = setup();
    await accountsC.grant('K', { userId: 'bob', role: 'VIEWER' }, as('dad'), H);
    expect(rolesOf(data, 'K')).toMatchObject({ kid: 'OWNER', bob: 'VIEWER' });
  });

  it('rejects targets outside the active household and duplicate grants', async () => {
    const { accountsC, data } = setup();
    await expect(accountsC.grant('A', { userId: 'outsider', role: 'VIEWER' }, as('alice'), H)).rejects.toBeInstanceOf(BadRequestException);
    await expect(accountsC.grant('A', { userId: 'bob', role: 'OWNER' }, as('alice'), H)).rejects.toBeInstanceOf(ConflictException);
    expect(rolesOf(data, 'A')).toEqual({ alice: 'OWNER', bob: 'VIEWER' });
  });

  it('never removes or demotes the last owner', async () => {
    const { accountsC, data } = setup();
    await expect(accountsC.revoke('A', 'alice', as('alice'), H)).rejects.toBeInstanceOf(BadRequestException);
    await expect(accountsC.change('A', 'alice', { role: 'VIEWER' }, as('alice'), H)).rejects.toBeInstanceOf(BadRequestException);
    expect(rolesOf(data, 'A').alice).toBe('OWNER');
    // with a second owner, the first may step down
    await accountsC.change('A', 'bob', { role: 'OWNER' }, as('alice'), H);
    await accountsC.change('A', 'alice', { role: 'VIEWER' }, as('bob'), H);
    await expect(accountsC.revoke('A', 'bob', as('bob'), H)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('revokes a viewer, who then loses access', async () => {
    const { accountsC, txC } = setup();
    await accountsC.revoke('A', 'bob', as('alice'), H);
    expect((await txC.list(as('bob'), H)).transactions).toEqual([]);
  });

  it('404 when revoking or changing a user without a row', async () => {
    const { accountsC } = setup();
    await expect(accountsC.revoke('A', 'carol', as('alice'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(accountsC.change('A', 'carol', { role: 'OWNER' }, as('alice'), H)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('DTO validation survives the global whitelist pipe', () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  const run = (value: any, metatype: any) => pipe.transform(value, { type: 'body', metatype });

  it('keeps grant and change fields and rejects invalid roles', async () => {
    await expect(run({ userId: 'u1', role: 'VIEWER' }, GrantAccessDto)).resolves.toMatchObject({ userId: 'u1', role: 'VIEWER' });
    await expect(run({ userId: 'u1', role: 'ADMIN' }, GrantAccessDto)).rejects.toBeDefined();
    await expect(run({ role: 'OWNER' }, GrantAccessDto)).rejects.toBeDefined();
    await expect(run({ role: 'OWNER' }, ChangeAccessDto)).resolves.toMatchObject({ role: 'OWNER' });
    await expect(run({ role: 'x' }, ChangeAccessDto)).rejects.toBeDefined();
  });

  it('keeps transaction body fields instead of stripping them', async () => {
    const body = { accountId: 'A', amount: -3, description: 'd', date: '2026-01-01' };
    await expect(run(body, CreateTransactionDto)).resolves.toMatchObject(body);
    await expect(run({ categoryId: 'c' }, UpdateCategoryDto)).resolves.toMatchObject({ categoryId: 'c' });
    await expect(run({ categoryId: null }, UpdateCategoryDto)).resolves.toMatchObject({ categoryId: null });
  });
});
