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
    beginConnection: jest.fn().mockResolvedValue({
      provider: 'mock',
      providerConnectionId: 'new-provider-connection',
      status: 'active',
    }),
    sync: jest.fn().mockResolvedValue({
      accounts: [
        { externalId: 'xa', name: 'A', currency: 'EUR', type: 'CURRENT', balance: 1 },
        { externalId: 'new', name: 'New', currency: 'EUR', type: 'CURRENT', balance: 2 },
      ],
      transactions: [],
    }),
  };
  world.prisma.bankConnection.create = async ({ data: connection }: any) => {
    world.data.connections.push(connection);
    return connection;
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

  it('transactions: viewer mutations through the controller are 404 and change nothing', async () => {
    const { txC, data } = setup();
    const before = JSON.stringify(data.transactions);
    await expect(txC.create({ accountId: 'A', amount: 1, description: 'v', date: '2026-01-01' }, as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(txC.updateCategory('tA', { categoryId: 'c' }, as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(txC.addTag('tA', 't', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(txC.removeTag('tA', 't', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(txC.delete('tA', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(JSON.stringify(data.transactions)).toBe(before);
    await expect(txC.delete('tA', as('alice'), H)).resolves.toBeDefined();
  });

  it('transactions: limit is clamped to 200 (default 50) and offset is non-negative', async () => {
    const { txC, data } = setup();
    for (let i = 0; i < 250; i++) data.transactions.push({ id: `bulk${i}`, accountId: 'A', householdId: H, amount: -1, date: new Date(2026, 0, 1) });
    expect((await txC.list(as('alice'), H, undefined, undefined, undefined, undefined, 100000)).transactions).toHaveLength(200);
    expect((await txC.list(as('alice'), H)).transactions).toHaveLength(50);
    expect((await txC.list(as('alice'), H, undefined, undefined, undefined, undefined, -5, -10)).transactions.length).toBeGreaterThan(0);
    expect((await txC.list(as('alice'), H, undefined, undefined, undefined, undefined, 'abc')).transactions).toHaveLength(50);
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

describe('connection and account responses never expose secrets', () => {
  const FORBIDDEN = ['connectionData', 'providerConnectionId'];
  it('connections list/get omit connectionData and providerConnectionId', async () => {
    const { connC } = setup();
    const list = await connC.list(as('bob'), H);
    const one = await connC.get('c1', as('bob'), H);
    for (const c of [...list, one]) for (const k of FORBIDDEN) expect(c).not.toHaveProperty(k);
    expect(one).toMatchObject({ id: 'c1', status: 'active' });
  });

  it('accounts list/detail omit them from the embedded bankConnection', async () => {
    const { accountsC } = setup();
    const list = await accountsC.list(as('bob'), H);
    const one = await accountsC.get('A', as('bob'), H);
    expect(list[0].bankConnection).toBeDefined();
    for (const a of [...list, one]) for (const k of FORBIDDEN) expect(a.bankConnection).not.toHaveProperty(k);
  });
});

describe('connection sync authorization', () => {
  it('rejects sync of a disconnected connection even for an admin, without calling the provider', async () => {
    const { connC, provider, data } = setup();
    await expect(connC.sync('c6', as('alice'), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(provider.sync).not.toHaveBeenCalled();
    expect(data.access.length).toBe(5);
  });

  it('after disconnect, nobody (not even a member) can resurrect the connection', async () => {
    const { connC, provider, data } = setup();
    await connC.disconnect('c2', as('kid'), H);
    await expect(connC.sync('c2', as('carol'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(connC.sync('c2', as('alice'), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(provider.sync).not.toHaveBeenCalled();
    expect(data.accounts.find((a) => a.bankConnectionId === 'c2')).toBeUndefined();
  });

  it('account-less connection: non-admin members get 404, household ADMIN may refresh without attaching accounts', async () => {
    const { connC, provider, data } = setup();
    await expect(connC.sync('c5', as('carol'), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(connC.sync('c5', as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(provider.sync).not.toHaveBeenCalled();
    await expect(connC.sync('c5', as('alice'), H)).resolves.toMatchObject({
      status: 'synced', accountsCreated: 0, accountsUpdated: 0,
    });
    expect(provider.sync).toHaveBeenCalledTimes(1);
    expect(data.accounts.filter((a) => a.bankConnectionId === 'c5')).toEqual([]);
  });

  it('disconnect is atomic: a failure while flagging the connection keeps the accounts', async () => {
    const { connC, prisma, data } = setup();
    const snapshot = JSON.stringify(data.accounts);
    prisma.$transaction = async (fn: any) => {
      const backup = JSON.parse(JSON.stringify(data.accounts));
      try { return await fn(prisma); } catch (e) { data.accounts.splice(0, data.accounts.length, ...backup); throw e; }
    };
    prisma.bankConnection.update = async () => { throw new Error('db down'); };
    await expect(connC.disconnect('c2', as('kid'), H)).rejects.toThrow('db down');
    expect(JSON.stringify(data.accounts)).toBe(snapshot);
  });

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

  it('initial connection discovery imports accounts with exactly one OWNER row for the initiator', async () => {
    const { connC, provider, data } = setup();
    const started = await connC.start(as('alice'), H);
    expect(provider.beginConnection).toHaveBeenCalledWith({ householdId: H, state: started.id });
    const discovered = data.accounts.filter((a) => a.bankConnectionId === started.id);
    expect(discovered.map((a) => a.externalId)).toEqual(['xa', 'new']);
    for (const account of discovered) {
      expect(data.access.filter((x) => x.accountId === account.id)).toEqual([
        expect.objectContaining({ userId: 'alice', role: 'OWNER' }),
      ]);
    }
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

  it('runs the last-owner guard and the write inside one prisma.$transaction', async () => {
    const { accountsC, prisma } = setup();
    const spy = jest.spyOn(prisma, '$transaction');
    await accountsC.change('A', 'bob', { role: 'OWNER' }, as('alice'), H);
    await accountsC.revoke('A', 'bob', as('alice'), H);
    expect(spy).toHaveBeenCalledTimes(2);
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
