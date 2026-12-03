import {
  BankingProvider,
  NormalizedAccount,
  NormalizedTransaction,
  ProviderCallback,
  ProviderConnection,
  ProviderContext,
  ProviderSyncResult,
} from '../interfaces/banking-provider.interface';
import {
  EnableBankingAccount,
  EnableBankingBalance,
  EnableBankingClient,
  EnableBankingHttpClient,
  EnableBankingTransaction,
  loadEnableBankingCredentials,
} from './enable-banking.client';

const BALANCE_PREFERENCE = ['CLBD', 'ITBD', 'CLAV', 'ITAV', 'XPCD', 'OPBD'];
const LOOKBACK_DAYS = 90;
const CONSENT_DAYS = 90;

export interface EnableBankingOptions {
  enabled: boolean;
  credentialsPath?: string;
  redirectUrl?: string;
  aspspName?: string;
  aspspCountry?: string;
  psuType?: 'personal' | 'business';
  lookbackDays?: number;
  client?: EnableBankingClient;
  now?: () => Date;
}

export class EnableBankingProvider implements BankingProvider {
  private readonly client: EnableBankingClient;
  private readonly redirectUrl: string;
  private readonly aspspName: string;
  private readonly aspspCountry: string;
  private readonly psuType: 'personal' | 'business';
  private readonly lookbackDays: number;
  private readonly now: () => Date;

  constructor(options: EnableBankingOptions) {
    if (!options.enabled) throw new Error('Enable Banking provider is disabled');
    this.redirectUrl = options.redirectUrl || '';
    this.aspspName = options.aspspName || '';
    this.aspspCountry = (options.aspspCountry || '').toUpperCase();
    this.psuType = options.psuType || 'personal';
    this.lookbackDays = options.lookbackDays ?? LOOKBACK_DAYS;
    this.now = options.now ?? (() => new Date());
    if (options.client) {
      this.client = options.client;
      return;
    }
    if (!options.credentialsPath) throw new Error('Enable Banking credentials path is required');
    this.client = new EnableBankingHttpClient(loadEnableBankingCredentials(options.credentialsPath));
  }

  async beginConnection(context: ProviderContext): Promise<ProviderConnection> {
    if (!this.aspspName || !this.aspspCountry) {
      throw new Error('Enable Banking ASPSP name and country are required');
    }
    if (!this.redirectUrl) throw new Error('Enable Banking redirect URL is required');

    const validUntil = addDays(this.now(), CONSENT_DAYS).toISOString();
    const started = await this.client.startAuthorization({
      aspspName: this.aspspName,
      aspspCountry: this.aspspCountry,
      state: context.state || context.householdId,
      redirectUrl: this.redirectUrl,
      validUntil,
      psuType: this.psuType,
    });
    return {
      provider: 'enable-banking',
      providerConnectionId: started.authorizationId,
      status: 'pending',
      authorizationUrl: started.url,
      consentExpiresAt: new Date(validUntil),
    };
  }

  async completeConnection(_context: ProviderContext, callback: ProviderCallback): Promise<ProviderConnection> {
    if (!callback.code) throw new Error('Enable Banking authorization code is required');
    const session = await this.client.authorizeSession(callback.code);
    return {
      provider: 'enable-banking',
      providerConnectionId: session.sessionId,
      status: 'active',
      consentExpiresAt: session.validUntil ? new Date(session.validUntil) : undefined,
    };
  }

  async listAccounts(connection: ProviderConnection): Promise<NormalizedAccount[]> {
    const session = await this.client.getSession(connection.providerConnectionId);
    if (session.status && session.status !== 'AUTHORIZED') {
      throw new Error(`Enable Banking session is ${session.status}`);
    }

    const accounts: NormalizedAccount[] = [];
    for (const accountId of session.accountIds) {
      const account = await this.client.getAccount(accountId);
      const balances = await this.client.getBalances(account.uid || accountId);
      accounts.push(normalizeAccount(account, balances, accountId));
    }
    return accounts;
  }

  async sync(connection: ProviderConnection): Promise<ProviderSyncResult> {
    const accounts = await this.listAccounts(connection);
    const range = transactionRange(this.now(), this.lookbackDays);
    const transactions: NormalizedTransaction[] = [];
    for (const account of accounts) {
      const page = await this.client.getTransactions(account.externalId, range);
      transactions.push(...page.flatMap((transaction, index) => normalizeTransaction(account, transaction, index)));
    }
    return { accounts, transactions };
  }

  async disconnect(connection: ProviderConnection): Promise<void> {
    if (!connection.providerConnectionId) return;
    await this.client.deleteSession(connection.providerConnectionId);
  }
}

function normalizeAccount(account: EnableBankingAccount, balances: EnableBankingBalance[], fallbackId: string): NormalizedAccount {
  const externalId = account.uid || fallbackId;
  const iban = account.account_id?.iban;
  const balance = pickBalance(balances);
  return {
    externalId,
    iban,
    bic: account.account_servicer?.bic_fi,
    name: account.name || account.product || account.details || iban || externalId,
    displayName: account.name || account.product,
    currency: account.currency || balance?.balance_amount?.currency || 'EUR',
    type: mapAccountType(account.cash_account_type),
    balance: Number(balance?.balance_amount?.amount ?? 0),
  };
}

function pickBalance(balances: EnableBankingBalance[]): EnableBankingBalance | undefined {
  for (const type of BALANCE_PREFERENCE) {
    const match = balances.find((balance) => balance.balance_type === type);
    if (match) return match;
  }
  return balances[0];
}

function mapAccountType(cashAccountType?: string): NormalizedAccount['type'] {
  switch (cashAccountType) {
    case 'SVGS':
    case 'LLSV':
      return 'SAVINGS';
    case 'CARD':
    case 'LOAN':
    case 'ODFT':
      return 'CREDIT';
    case 'CACC':
    case 'TRAN':
    case 'SLRY':
    case 'SACC':
    case 'CASH':
      return 'CURRENT';
    default:
      return 'OTHER';
  }
}

function normalizeTransaction(
  account: NormalizedAccount,
  transaction: EnableBankingTransaction,
  index: number,
): NormalizedTransaction[] {
  if (transaction.status && transaction.status !== 'BOOK') return [];
  const rawAmount = Number(transaction.transaction_amount?.amount);
  if (!Number.isFinite(rawAmount)) return [];
  const amount = transaction.credit_debit_indicator === 'DBIT' ? -Math.abs(rawAmount) : Math.abs(rawAmount);
  const dateValue = transaction.booking_date || transaction.transaction_date || transaction.value_date;
  if (!dateValue) return [];
  const remittance = (transaction.remittance_information || []).filter(Boolean).join(' ');
  const counterparty = transaction.credit_debit_indicator === 'DBIT' ? transaction.creditor?.name : transaction.debtor?.name;
  return [{
    accountExternalId: account.externalId,
    externalId: transaction.entry_reference || `${dateValue}:${amount}:${index}`,
    amount,
    currency: transaction.transaction_amount?.currency || account.currency,
    description: remittance || counterparty || 'Bank transaction',
    merchantName: counterparty,
    merchantCategoryCode: transaction.merchant_category_code || undefined,
    bankTransactionCode: transaction.bank_transaction_code?.code || undefined,
    date: new Date(dateValue),
  }];
}

function transactionRange(now: Date, lookbackDays: number): { dateFrom: string; dateTo: string } {
  return {
    dateFrom: isoDate(addDays(now, -lookbackDays)),
    dateTo: isoDate(now),
  };
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
