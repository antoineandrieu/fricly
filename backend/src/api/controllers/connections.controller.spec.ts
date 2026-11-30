import { ConnectionsController } from './connections.controller';

describe('ConnectionsController.sync', () => {
  it('returns only safe synchronization counters for the authenticated household', async () => {
    const connectionsService: any = {
      sync: jest.fn().mockResolvedValue({
        accountsCreated: 1, accountsUpdated: 0, transactionsCreated: 2, transactionsUpdated: 0,
        syncedAt: new Date('2026-01-02'), connectionData: { apiKey: 'secret' }, credentialsPath: '/secret.json',
      }),
    };
    const householdsService: any = { getHouseholdByUserId: jest.fn().mockResolvedValue({ id: 'household-1' }) };
    const controller = new ConnectionsController(connectionsService, householdsService);

    await expect(controller.sync('connection-1', { user: { userId: 'user-1' } })).resolves.toEqual({
      status: 'synced', accountsCreated: 1, accountsUpdated: 0,
      transactionsCreated: 2, transactionsUpdated: 0, syncedAt: new Date('2026-01-02'),
    });
    expect(connectionsService.sync).toHaveBeenCalledWith('connection-1', 'household-1', 'user-1');
  });
});
