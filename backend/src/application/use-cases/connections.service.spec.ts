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
    const service = new ConnectionsService(prisma, {} as any, provider);

    await expect(service.sync('connection-1', 'household-1')).resolves.toMatchObject({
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
});
