import { OpenBankingClient } from '@open-banking-io/client';
import {
  BankingProvider,
  NormalizedAccount,
  ProviderCallback,
  ProviderConnection,
  ProviderContext,
  ProviderSyncResult,
} from '../interfaces/banking-provider.interface';

type OpenBankingClientLike = {
  getAccounts(): Promise<any[]>;
  getTransactions(accountId: string, options?: { limit?: number }): Promise<{ items: any[] }>;
  sync?(accountId: string): Promise<unknown>;
};

export interface OpenBankingIoOptions {
  enabled: boolean;
  credentialsPath?: string;
  client?: OpenBankingClientLike;
}

export class OpenBankingIoProvider implements BankingProvider {
  private readonly client: OpenBankingClientLike;

  constructor(options: OpenBankingIoOptions) {
    if (!options.enabled) throw new Error('Open Banking provider is disabled');
    if (!options.credentialsPath) throw new Error('Open Banking credentials path is required');
    this.client = options.client ?? OpenBankingClient.fromCredentials(options.credentialsPath);
  }

  async beginConnection(_context: ProviderContext): Promise<ProviderConnection> {
    throw new Error('not_supported: open-banking.io connection flow is not configured');
  }

  async completeConnection(_context: ProviderContext, _callback: ProviderCallback): Promise<ProviderConnection> {
    throw new Error('not_supported: open-banking.io connection callback is not configured');
  }

  async listAccounts(_connection: ProviderConnection): Promise<NormalizedAccount[]> {
    const accounts = await this.client.getAccounts();
    return accounts.map((account) => ({
      externalId: account.id,
      iban: account.iban,
      bic: account.bic,
      name: account.displayName ?? account.ownerName ?? account.iban ?? account.id,
      displayName: account.displayName,
      ownerName: account.ownerName,
      currency: account.currency,
      type: 'CURRENT',
      balance: Number(account.balances?.find((balance: any) => balance.type === 'ITBD')?.amount ?? 0),
    }));
  }

  async sync(connection: ProviderConnection): Promise<ProviderSyncResult> {
    const accounts = await this.listAccounts(connection);
    const transactions = (await Promise.all(accounts.map(async (account) => {
      if (this.client.sync) await this.client.sync(account.externalId);
      const page = await this.client.getTransactions(account.externalId, { limit: 100 });
      return page.items.map((transaction) => ({
        accountExternalId: account.externalId,
        externalId: transaction.id,
        amount: Number(transaction.amount),
        currency: transaction.currency ?? account.currency,
        description: transaction.creditorName ?? transaction.debtorName ?? transaction.remittanceInformationUnstructured ?? 'Bank transaction',
        merchantName: transaction.creditorName ?? transaction.debtorName,
        date: new Date(transaction.bookingDate),
      }));
    }))).flat();
    return { accounts, transactions };
  }

  async disconnect(_connection: ProviderConnection): Promise<void> {}
}
