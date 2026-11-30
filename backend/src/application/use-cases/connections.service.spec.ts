import { ConnectionsService } from './connections.service';

describe('ConnectionsService.sync', () => {
  it('upserts provider data and only marks the connection synced after success', async () => {
    const connection = {
      id: 'connection-1', householdId: 'household-1', provider: 'mock',
      providerConnectionId: 'mock-household-1', status: 'active', accounts: [],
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
      accountsCreated: 1,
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

    await service.sync('connection-1', 'household-1', 'connecting-user');
    await service.sync('connection-1', 'household-1', 'connecting-user');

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
      providerConnectionId: 'mock-household-1', status: 'active', accounts: [],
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
});
