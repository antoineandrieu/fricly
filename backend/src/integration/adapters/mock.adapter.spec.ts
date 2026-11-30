import { MockAdapter } from './mock.adapter';

describe('MockAdapter', () => {
  it('returns stable normalized accounts and transactions for repeated syncs', async () => {
    const provider = new MockAdapter();
    const connection = {
      provider: 'mock',
      providerConnectionId: 'demo-household',
      status: 'active' as const,
    };

    const firstSync = await provider.sync(connection);
    const secondSync = await provider.sync(connection);

    expect(firstSync.accounts).toEqual(secondSync.accounts);
    expect(firstSync.transactions).toEqual(secondSync.transactions);
    expect(firstSync.accounts[0]).toMatchObject({
      externalId: 'mock-account-current',
      currency: 'EUR',
      balance: 2500,
    });
    expect(firstSync.transactions[0]).toMatchObject({
      externalId: 'mock-transaction-0',
      currency: 'EUR',
      amount: -49.99,
      description: 'Amazon.com',
    });
  });
});
