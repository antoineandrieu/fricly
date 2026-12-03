import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { generateKeyPairSync } from 'crypto';
import jwt from 'jsonwebtoken';
import { EnableBankingProvider } from './enable-banking.provider';
import { EnableBankingClient, loadEnableBankingCredentials, signEnableBankingJwt } from './enable-banking.client';

describe('EnableBankingProvider', () => {
  const now = () => new Date('2026-03-01T00:00:00.000Z');

  it('refuses to start when disabled or when credentials are missing', () => {
    expect(() => new EnableBankingProvider({ enabled: false })).toThrow('Enable Banking provider is disabled');
    expect(() => new EnableBankingProvider({ enabled: true })).toThrow('credentials path');
  });

  it('reads applicationId and a private key path from the credentials file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'enable-banking-'));
    const keyPath = join(dir, 'private.key');
    writeFileSync(keyPath, '-----BEGIN PRIVATE KEY-----\\nline\\n-----END PRIVATE KEY-----\\n');
    writeFileSync(join(dir, 'credentials.json'), JSON.stringify({ applicationId: 'app-1', privateKeyPath: keyPath }));

    expect(loadEnableBankingCredentials(join(dir, 'credentials.json'))).toEqual({
      applicationId: 'app-1',
      privateKey: '-----BEGIN PRIVATE KEY-----\nline\n-----END PRIVATE KEY-----\n',
    });
  });

  it('signs an RS256 JWT whose kid is the application id', () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const token = signEnableBankingJwt({ applicationId: 'app-1', privateKey: pem }, 1_700_000_000);
    const decoded = jwt.decode(token, { complete: true }) as { header: { kid?: string; alg?: string }; payload: { iss?: string; aud?: string } };

    expect(decoded.header).toMatchObject({ alg: 'RS256', kid: 'app-1' });
    expect(decoded.payload).toMatchObject({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', exp: 1_700_003_600 });
  });

  it('starts and completes a connection', async () => {
    const client = fakeClient();
    const provider = new EnableBankingProvider({
      enabled: true,
      redirectUrl: 'http://localhost:3000/dashboard/accounts',
      aspspName: 'BoursoBank',
      aspspCountry: 'fr',
      client,
      now,
    });

    await expect(provider.beginConnection({ householdId: 'household-1', state: 'connection-1' })).resolves.toMatchObject({
      provider: 'enable-banking',
      providerConnectionId: 'auth-1',
      status: 'pending',
      authorizationUrl: 'https://auth.example/start',
    });
    expect(client.startAuthorization).toHaveBeenCalledWith(expect.objectContaining({ state: 'connection-1' }));
    await expect(provider.completeConnection({ householdId: 'household-1' }, { code: 'code-1' })).resolves.toMatchObject({
      provider: 'enable-banking',
      providerConnectionId: 'session-1',
      status: 'active',
    });
  });

  it('requires the bank name, country and redirect URL before starting authorization', async () => {
    const provider = new EnableBankingProvider({ enabled: true, client: fakeClient(), now });
    await expect(provider.beginConnection({ householdId: 'household-1' })).rejects.toThrow('ASPSP');
  });

  it('normalizes booked balances and signed transactions for the last 90 days', async () => {
    const client = fakeClient();
    const provider = new EnableBankingProvider({ enabled: true, client, now });

    await expect(provider.sync({ provider: 'enable-banking', providerConnectionId: 'session-1', status: 'active' }))
      .resolves.toMatchObject({
        accounts: [
          { externalId: 'acc-1', iban: 'FR761234', name: 'Compte courant', currency: 'EUR', type: 'CURRENT', balance: 12.5 },
          { externalId: 'acc-2', name: 'Livret', type: 'SAVINGS', balance: 100 },
        ],
        transactions: [
          { accountExternalId: 'acc-1', externalId: 'tx-1', amount: -4, description: 'Lunch', merchantName: 'Cafe', merchantCategoryCode: '5812', bankTransactionCode: 'SALA' },
        ],
      });
    expect(client.getTransactions).toHaveBeenCalledWith('acc-1', { dateFrom: '2025-12-01', dateTo: '2026-03-01' });
  });

  it('refuses to sync a session that is no longer authorized', async () => {
    const client = fakeClient();
    client.getSession = jest.fn().mockResolvedValue({ status: 'EXPIRED', accountIds: [] });
    const provider = new EnableBankingProvider({ enabled: true, client, now });

    await expect(provider.sync({ provider: 'enable-banking', providerConnectionId: 'session-1', status: 'active' }))
      .rejects.toThrow('EXPIRED');
  });
});

function fakeClient(): EnableBankingClient {
  return {
    startAuthorization: jest.fn().mockResolvedValue({ url: 'https://auth.example/start', authorizationId: 'auth-1' }),
    authorizeSession: jest.fn().mockResolvedValue({ sessionId: 'session-1', validUntil: '2026-06-01T00:00:00.000Z' }),
    getSession: jest.fn().mockResolvedValue({ status: 'AUTHORIZED', accountIds: ['acc-1', 'acc-2'] }),
    getAccount: jest.fn().mockImplementation(async (accountId: string) => {
      if (accountId === 'acc-2') return { uid: 'acc-2', name: 'Livret', currency: 'EUR', cash_account_type: 'SVGS' };
      return {
        uid: 'acc-1',
        name: 'Compte courant',
        currency: 'EUR',
        cash_account_type: 'CACC',
        account_id: { iban: 'FR761234' },
      };
    }),
    getBalances: jest.fn().mockImplementation(async (accountId: string) => {
      if (accountId === 'acc-2') return [{ balance_type: 'CLBD', balance_amount: { amount: '100', currency: 'EUR' } }];
      return [
        { balance_type: 'CLAV', balance_amount: { amount: '9', currency: 'EUR' } },
        { balance_type: 'CLBD', balance_amount: { amount: '12.5', currency: 'EUR' } },
      ];
    }),
    getTransactions: jest.fn().mockImplementation(async (accountId: string) => {
      if (accountId !== 'acc-1') return [];
      return [
        {
          entry_reference: 'tx-1',
          transaction_amount: { amount: '4.00', currency: 'EUR' },
          credit_debit_indicator: 'DBIT',
          status: 'BOOK',
          booking_date: '2026-01-02',
          remittance_information: ['Lunch'],
          merchant_category_code: '5812',
          bank_transaction_code: { code: 'SALA' },
          creditor: { name: 'Cafe' },
        },
        {
          entry_reference: 'tx-pending',
          transaction_amount: { amount: '1', currency: 'EUR' },
          credit_debit_indicator: 'DBIT',
          status: 'PDNG',
          booking_date: '2026-01-03',
        },
      ];
    }),
    deleteSession: jest.fn().mockResolvedValue(undefined),
  };
}
