import { OpenBankingIoProvider } from './open-banking-io.provider';

describe('OpenBankingIoProvider', () => {
  it('refuses to start without an enabled server-only credentials path', () => {
    expect(() => new OpenBankingIoProvider({ enabled: false })).toThrow('Open Banking provider is disabled');
    expect(() => new OpenBankingIoProvider({ enabled: true })).toThrow('credentials path');
  });

  it('normalizes accounts and transactions through an injected SDK client', async () => {
    const provider = new OpenBankingIoProvider({
      enabled: true,
      credentialsPath: '/server-only/credentials.json',
      client: {
        getAccounts: async () => [{ id: 'acc-1', displayName: 'Main', currency: 'EUR', balances: [{ type: 'ITBD', amount: '12.5' }] }],
        getTransactions: async () => ({ items: [{ id: 'tx-1', accountId: 'acc-1', amount: '-4', currency: 'EUR', creditorName: 'Lunch', bookingDate: '2026-01-02' }] }),
      },
    });

    await expect(provider.sync({ provider: 'open-banking-io', providerConnectionId: 'connection-1', status: 'active' }))
      .resolves.toMatchObject({ accounts: [{ externalId: 'acc-1', balance: 12.5 }], transactions: [{ externalId: 'tx-1', amount: -4 }] });
  });
});
