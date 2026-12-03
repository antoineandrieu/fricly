import { ConnectionsController } from './connections.controller';

describe('ConnectionsController.sync', () => {
  it('returns only safe synchronization counters for the authenticated household', async () => {
    const connectionsService: any = {
      sync: jest.fn().mockResolvedValue({
        accountsCreated: 1, accountsUpdated: 0, transactionsCreated: 2, transactionsUpdated: 0,
        syncedAt: new Date('2026-01-02'), connectionData: { apiKey: 'secret' }, credentialsPath: '/secret.json',
      }),
    };
    const accessService: any = { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) };
    const controller = new ConnectionsController(connectionsService, accessService);

    await expect(controller.sync('connection-1', { user: { userId: 'user-1' } }, 'household-1')).resolves.toEqual({
      status: 'synced', accountsCreated: 1, accountsUpdated: 0,
      transactionsCreated: 2, transactionsUpdated: 0, syncedAt: new Date('2026-01-02'),
    });
    expect(connectionsService.sync).toHaveBeenCalledWith('connection-1', 'household-1', 'user-1');
  });

  it('starts a connection without returning the remote id', async () => {
    const connectionsService: any = {
      start: jest.fn().mockResolvedValue({ id: 'connection-1', status: 'pending', authorizationUrl: 'https://bank.example/start' }),
    };
    const accessService: any = { requireHouseholdMember: jest.fn() };
    const controller = new ConnectionsController(connectionsService, accessService);

    await expect(controller.start({ user: { userId: 'user-1' } }, 'household-1')).resolves.toEqual({
      id: 'connection-1', status: 'pending', authorizationUrl: 'https://bank.example/start',
    });
    expect(connectionsService.start).toHaveBeenCalledWith('user-1', 'household-1');
  });
});
