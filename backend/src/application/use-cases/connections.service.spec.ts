import { ConnectionsService } from './connections.service';

describe('ConnectionsService.sync', () => {
  it('upserts provider data and only marks the connection synced after success', async () => {
    const connection = {
      id: 'connection-1', householdId: 'household-1', provider: 'mock',
      providerConnectionId: 'mock-household-1', status: 'active',
      accounts: [{ id: 'account-1', externalId: 'account-external-1' }],
    };
    const prisma: any = {
      bankConnection: {
        findFirst: jest.fn().mockResolvedValue(connection),
        update: jest.fn().mockResolvedValue(connection),
      },
      account: { upsert: jest.fn().mockResolvedValue({ id: 'account-1' }) },
      transaction: { upsert: jest.fn().mockResolvedValue({ id: 'transaction-1' }) },
    };
    const provider: any = {
      sync: jest.fn().mockResolvedValue({
        accounts: [{ externalId: 'account-external-1', name: 'Checking', currency: 'EUR', type: 'CURRENT', balance: 42 }],
        transactions: [{ accountExternalId: 'account-external-1', externalId: 'transaction-external-1', amount: -9, currency: 'EUR', description: 'Coffee', date: new Date('2026-01-01') }],
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireConnectionSyncAccess: jest.fn() } as any);

    await expect(service.sync('connection-1', 'household-1', 'connecting-user')).resolves.toMatchObject({
      accountsCreated: 0,
      accountsUpdated: 1,
      transactionsCreated: 1,
    });
    expect(provider.sync).toHaveBeenCalledWith({
      provider: 'mock', providerConnectionId: 'mock-household-1', status: 'active',
    });
    expect(prisma.bankConnection.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ lastSyncAt: expect.any(Date) }),
    }));
  });

  it('creates one owner access atomically for a newly imported account and preserves it on resync', async () => {
    const connection = {
      id: 'connection-1', householdId: 'household-1', provider: 'mock',
      providerConnectionId: 'mock-household-1', status: 'active', accounts: [],
    };
    const prisma: any = {
      bankConnection: { findFirst: jest.fn().mockResolvedValue(connection), update: jest.fn() },
      account: {
        findUnique: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'account-1' }),
        upsert: jest.fn().mockResolvedValue({ id: 'account-1' }),
      },
      transaction: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({}) },
    };
    const provider: any = {
      sync: jest.fn().mockResolvedValue({
        accounts: [{ externalId: 'account-external-1', name: 'Checking', currency: 'EUR', type: 'CURRENT', balance: 42 }],
        transactions: [],
      }),
    };
    const service: any = new ConnectionsService(prisma, provider, { requireConnectionSyncAccess: jest.fn() } as any);

    await service.applySync(connection, 'connecting-user', 'import');
    await service.applySync(connection, 'connecting-user', 'import');

    expect(prisma.account.upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({
      create: expect.objectContaining({
        access: { create: { userId: 'connecting-user', role: 'OWNER' } },
      }),
    }));
    expect(prisma.account.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({
      update: expect.not.objectContaining({ access: expect.anything() }),
    }));
  });

  it('only writes columns that exist in the Prisma schema', async () => {
    const connection = {
      id: 'connection-1', householdId: 'household-1', provider: 'mock',
      providerConnectionId: 'mock-household-1', status: 'active',
      accounts: [{ id: 'account-1', externalId: 'a1' }],
    };
    const prisma: any = {
      bankConnection: { findFirst: jest.fn().mockResolvedValue(connection), update: jest.fn() },
      account: { upsert: jest.fn().mockResolvedValue({ id: 'account-1' }) },
      transaction: { upsert: jest.fn().mockResolvedValue({ id: 'transaction-1' }) },
    };
    const provider: any = {
      sync: jest.fn().mockResolvedValue({
        accounts: [{ externalId: 'a1', name: 'Checking', ownerName: 'Demo User', currency: 'EUR', type: 'CURRENT', balance: 42 }],
        transactions: [{ accountExternalId: 'a1', externalId: 't1', amount: -9, currency: 'EUR', description: 'Coffee', date: new Date('2026-01-01') }],
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireConnectionSyncAccess: jest.fn() } as any);

    await service.sync('connection-1', 'household-1', 'connecting-user');

    const accountCall = prisma.account.upsert.mock.calls[0][0];
    expect(accountCall.create).not.toHaveProperty('ownerName');
    expect(accountCall.update).not.toHaveProperty('ownerName');
    const txCall = prisma.transaction.upsert.mock.calls[0][0];
    expect(txCall.create).not.toHaveProperty('accountExternalId');
    expect(txCall.update).not.toHaveProperty('accountExternalId');
  });

  it('refreshes the linked account and ignores any other account in the bank session', async () => {
    const connection = {
      id: 'connection-1', householdId: 'household-1', provider: 'enable-banking',
      providerConnectionId: 'session-1', status: 'active',
      accounts: [{ id: 'account-1', externalId: 'current', iban: 'FR7601' }],
    };
    const prisma: any = {
      bankConnection: { findFirst: jest.fn().mockResolvedValue(connection), update: jest.fn() },
      account: { upsert: jest.fn().mockResolvedValue({ id: 'account-1' }) },
      transaction: { upsert: jest.fn() },
    };
    const provider: any = {
      sync: jest.fn().mockResolvedValue({
        accounts: [
          { externalId: 'current', iban: 'FR7601', name: 'Courant', currency: 'EUR', type: 'CURRENT', balance: 10 },
          { externalId: 'savings', iban: 'FR7602', name: 'Livret', currency: 'EUR', type: 'SAVINGS', balance: 20 },
        ],
        transactions: [],
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireConnectionSyncAccess: jest.fn() } as any);

    await expect(service.sync('connection-1', 'household-1', 'user-1')).resolves.toMatchObject({
      accountsCreated: 0, accountsUpdated: 1, accountsSkipped: 0,
    });
    expect(prisma.account.upsert).toHaveBeenCalledTimes(1);
  });

  it('writes a category only from a saved merchant rule or a bank code, and keeps a manual choice', async () => {
    const connection = {
      id: 'connection-1', householdId: 'household-1', provider: 'enable-banking',
      providerConnectionId: 'session-1', status: 'active',
      accounts: [{ id: 'account-1', externalId: 'current' }],
    };
    const prisma: any = {
      bankConnection: { findFirst: jest.fn().mockResolvedValue(connection), update: jest.fn() },
      category: { findMany: jest.fn().mockResolvedValue([{ id: 'food', name: 'Food & Drink' }, { id: 'groceries', name: 'Groceries' }]) },
      categoryRule: { findMany: jest.fn().mockResolvedValue([{ merchantKey: 'carrefour', categoryId: 'groceries' }]) },
      account: { upsert: jest.fn().mockResolvedValue({ id: 'account-1' }) },
      transaction: {
        findUnique: jest.fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: 'rent', categorySource: 'manual', categoryId: 'custom' }),
        upsert: jest.fn().mockResolvedValue({}),
      },
    };
    const provider: any = {
      sync: jest.fn().mockResolvedValue({
        accounts: [{ externalId: 'current', name: 'Courant', currency: 'EUR', type: 'CURRENT', balance: 10 }],
        transactions: [
          { accountExternalId: 'current', externalId: 'shop', amount: -10, currency: 'EUR', description: 'Courses', merchantName: 'Carrefour', date: new Date('2026-12-01') },
          { accountExternalId: 'current', externalId: 'lunch', amount: -12, currency: 'EUR', description: 'Dejeuner', merchantName: 'Cafe', merchantCategoryCode: '5812', date: new Date('2026-12-02') },
          { accountExternalId: 'current', externalId: 'rent', amount: -900, currency: 'EUR', description: 'Loyer', merchantName: 'SCI', date: new Date('2026-12-03') },
        ],
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireConnectionSyncAccess: jest.fn() } as any);

    await service.sync('connection-1', 'household-1', 'user-1');

    expect(prisma.transaction.upsert.mock.calls[0][0].create).toMatchObject({ categoryId: 'groceries', categorySource: 'rule' });
    expect(prisma.transaction.upsert.mock.calls[1][0].create).toMatchObject({ categoryId: 'food', categorySource: 'bank', merchantCategoryCode: '5812' });
    expect(prisma.transaction.upsert.mock.calls[2][0].update).not.toHaveProperty('categoryId');
  });
});

describe('ConnectionsService connection start', () => {
  it('returns the bank URL and keeps the remote id off the response', async () => {
    const prisma: any = {
      bankConnection: { create: jest.fn().mockImplementation(async ({ data }: any) => data) },
    };
    const provider: any = {
      beginConnection: jest.fn().mockResolvedValue({
        provider: 'enable-banking', providerConnectionId: 'auth-1', status: 'pending',
        authorizationUrl: 'https://bank.example/start', consentExpiresAt: new Date('2026-06-01'),
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireHouseholdWriter: jest.fn() } as any);

    const result = await service.start('user-1', 'household-1');

    expect(result).toEqual({ id: expect.any(String), status: 'pending', authorizationUrl: 'https://bank.example/start' });
    expect(result).not.toHaveProperty('providerConnectionId');
    expect(provider.beginConnection).toHaveBeenCalledWith({ householdId: 'household-1', state: result.id });
  });

  it('imports accounts immediately when the provider does not redirect', async () => {
    const prisma: any = {
      bankConnection: {
        create: jest.fn().mockImplementation(async ({ data }: any) => ({ ...data, consentExpiresAt: null })),
        update: jest.fn(),
      },
      account: { upsert: jest.fn().mockResolvedValue({ id: 'account-1' }) },
      transaction: { upsert: jest.fn().mockResolvedValue({ id: 'transaction-1' }) },
    };
    const provider: any = {
      beginConnection: jest.fn().mockResolvedValue({
        provider: 'mock', providerConnectionId: 'mock-1', status: 'active',
      }),
      sync: jest.fn().mockResolvedValue({ accounts: [], transactions: [] }),
    };
    const service = new ConnectionsService(prisma, provider, { requireHouseholdWriter: jest.fn() } as any);

    await expect(service.start('user-1', 'household-1')).resolves.toMatchObject({ status: 'active', authorizationUrl: null });
    expect(provider.sync).toHaveBeenCalled();
  });

  it('exchanges the callback once, then treats a repeat as already done', async () => {
    const pending = {
      id: 'connection-1', householdId: 'household-1', provider: 'enable-banking',
      providerConnectionId: 'auth-1', status: 'failed',
    };
    const prisma: any = {
      bankConnection: {
        updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 }),
        findFirst: jest.fn().mockResolvedValueOnce(pending).mockResolvedValueOnce({ ...pending, status: 'active', lastSyncAt: new Date('2026-06-01') }),
        update: jest.fn().mockResolvedValue({ ...pending, providerConnectionId: 'session-1', status: 'active' }),
      },
      account: { upsert: jest.fn().mockResolvedValue({ id: 'account-1' }) },
      transaction: { upsert: jest.fn() },
    };
    const provider: any = {
      completeConnection: jest.fn().mockResolvedValue({ provider: 'enable-banking', providerConnectionId: 'session-1', status: 'active' }),
      sync: jest.fn().mockResolvedValue({
        accounts: [{ externalId: 'acc-1', name: 'Courant', currency: 'EUR', type: 'CURRENT', balance: 10 }],
        transactions: [],
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireHouseholdWriter: jest.fn() } as any);

    await expect(service.complete('user-1', 'household-1', 'code-1', 'connection-1')).resolves.toMatchObject({
      connectionId: 'connection-1', status: 'synced', accountsCreated: 1,
    });
    await expect(service.complete('user-1', 'household-1', 'code-1', 'connection-1')).resolves.toMatchObject({
      connectionId: 'connection-1', accountsCreated: 0,
    });
    expect(provider.completeConnection).toHaveBeenCalledTimes(1);
    expect(provider.sync).toHaveBeenCalledWith(expect.objectContaining({ providerConnectionId: 'session-1' }));
  });

  it('imports the new account and skips the one the household already has', async () => {
    const prisma: any = {
      bankConnection: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValue({ id: 'connection-2', householdId: 'household-1', status: 'failed' }),
        update: jest.fn().mockImplementation(async () => ({
          id: 'connection-2', householdId: 'household-1', provider: 'enable-banking', providerConnectionId: 'session-2', status: 'active',
        })),
      },
      account: {
        findFirst: jest.fn().mockImplementation(async ({ where }: any) => (
          where.iban === 'FR7601' ? { id: 'account-1', bankConnectionId: 'connection-1' } : null
        )),
        upsert: jest.fn().mockResolvedValue({ id: 'account-2' }),
      },
      transaction: { upsert: jest.fn() },
    };
    const provider: any = {
      completeConnection: jest.fn().mockResolvedValue({ provider: 'enable-banking', providerConnectionId: 'session-2', status: 'active' }),
      sync: jest.fn().mockResolvedValue({
        accounts: [
          { externalId: 'current', iban: 'FR76 01', name: 'Courant', currency: 'EUR', type: 'CURRENT', balance: 10 },
          { externalId: 'savings', iban: 'FR7602', name: 'Livret', currency: 'EUR', type: 'SAVINGS', balance: 20 },
        ],
        transactions: [],
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireHouseholdWriter: jest.fn() } as any);

    await expect(service.complete('user-1', 'household-1', 'code', 'connection-2')).resolves.toMatchObject({
      accountsCreated: 1, accountsSkipped: 1,
    });
    expect(prisma.account.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.account.upsert.mock.calls[0][0].create.iban).toBe('FR7602');
  });

  it('removes the new connection when every returned account is already connected', async () => {
    const prisma: any = {
      bankConnection: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValue({ id: 'connection-2', householdId: 'household-1', status: 'failed' }),
        update: jest.fn().mockImplementation(async () => ({
          id: 'connection-2', householdId: 'household-1', provider: 'enable-banking', providerConnectionId: 'session-2', status: 'active',
        })),
        delete: jest.fn(),
      },
      account: {
        findFirst: jest.fn().mockResolvedValue({ id: 'account-1', bankConnectionId: 'connection-1' }),
        upsert: jest.fn(),
      },
      transaction: { upsert: jest.fn() },
    };
    const provider: any = {
      completeConnection: jest.fn().mockResolvedValue({ provider: 'enable-banking', providerConnectionId: 'session-2', status: 'active' }),
      sync: jest.fn().mockResolvedValue({
        accounts: [{ externalId: 'current', iban: 'FR7601', name: 'Courant', currency: 'EUR', type: 'CURRENT', balance: 10 }],
        transactions: [],
      }),
    };
    const service = new ConnectionsService(prisma, provider, { requireHouseholdWriter: jest.fn() } as any);

    await expect(service.complete('user-1', 'household-1', 'code', 'connection-2')).resolves.toMatchObject({
      accountsCreated: 0, accountsSkipped: 1,
    });
    expect(prisma.account.upsert).not.toHaveBeenCalled();
    expect(prisma.bankConnection.delete).toHaveBeenCalledWith({ where: { id: 'connection-2' } });
    expect(prisma.bankConnection.update).toHaveBeenCalledTimes(1);
  });
});
