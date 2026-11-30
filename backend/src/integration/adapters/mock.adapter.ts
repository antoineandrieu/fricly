import { Injectable } from '@nestjs/common';
import {
  BankingProvider,
  NormalizedAccount,
  NormalizedTransaction,
  ProviderCallback,
  ProviderConnection,
  ProviderContext,
  ProviderSyncResult,
} from '../interfaces/banking-provider.interface';

@Injectable()
export class MockAdapter implements BankingProvider {
  private readonly accounts: NormalizedAccount[] = [
    {
      externalId: 'mock-account-current',
      iban: 'NL58MOCK1234567890',
      bic: 'MOCKNL2A',
      name: 'Main Checking',
      displayName: 'Primary Account',
      ownerName: 'Demo User',
      currency: 'EUR',
      type: 'CURRENT',
      balance: 2500,
    },
    {
      externalId: 'mock-account-savings',
      iban: 'NL58MOCK9876543210',
      bic: 'MOCKNL2A',
      name: 'Savings Account',
      displayName: 'Emergency Fund',
      ownerName: 'Demo User',
      currency: 'EUR',
      type: 'SAVINGS',
      balance: 10000,
    },
  ];

  async beginConnection(context: ProviderContext): Promise<ProviderConnection> {
    return {
      provider: 'mock',
      providerConnectionId: `mock-${context.householdId}`,
      status: 'active',
    };
  }

  async completeConnection(
    context: ProviderContext,
    _callback: ProviderCallback,
  ): Promise<ProviderConnection> {
    return this.beginConnection(context);
  }

  async listAccounts(_connection: ProviderConnection): Promise<NormalizedAccount[]> {
    return this.accounts;
  }

  async sync(connection: ProviderConnection): Promise<ProviderSyncResult> {
    const accounts = await this.listAccounts(connection);
    const transactions: NormalizedTransaction[] = [
      {
        accountExternalId: 'mock-account-current',
        externalId: 'mock-transaction-0',
        amount: -49.99,
        currency: 'EUR',
        description: 'Amazon.com',
        merchantName: 'Amazon',
        date: new Date('2026-01-15T00:00:00.000Z'),
      },
      {
        accountExternalId: 'mock-account-current',
        externalId: 'mock-transaction-1',
        amount: 3500,
        currency: 'EUR',
        description: 'Monthly Salary',
        merchantName: 'Salary',
        date: new Date('2026-01-01T00:00:00.000Z'),
      },
    ];

    return { accounts, transactions };
  }

  async disconnect(_connection: ProviderConnection): Promise<void> {}
}
