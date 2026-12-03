export type ProviderConnectionStatus =
  | 'pending'
  | 'active'
  | 'reconnect_required'
  | 'disconnected'
  | 'failed';

export interface ProviderContext {
  householdId: string;
  /** Round-trips through the bank and comes back as the callback state. */
  state?: string;
}

export interface ProviderCallback {
  code?: string;
  state?: string;
}

export interface ProviderConnection {
  provider: string;
  providerConnectionId: string;
  status: ProviderConnectionStatus;
  consentExpiresAt?: Date;
  authorizationUrl?: string;
}

export interface NormalizedAccount {
  externalId: string;
  iban?: string;
  bic?: string;
  name: string;
  displayName?: string;
  ownerName?: string;
  currency: string;
  type: 'CURRENT' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT' | 'OTHER';
  balance: number;
}

export interface NormalizedTransaction {
  accountExternalId: string;
  externalId: string;
  amount: number;
  currency: string;
  description: string;
  merchantName?: string;
  merchantCategoryCode?: string;
  bankTransactionCode?: string;
  date: Date;
}

export interface ProviderSyncResult {
  accounts: NormalizedAccount[];
  transactions: NormalizedTransaction[];
}

export interface BankingProvider {
  beginConnection(context: ProviderContext): Promise<ProviderConnection>;
  completeConnection(
    context: ProviderContext,
    callback: ProviderCallback,
  ): Promise<ProviderConnection>;
  listAccounts(connection: ProviderConnection): Promise<NormalizedAccount[]>;
  sync(connection: ProviderConnection): Promise<ProviderSyncResult>;
  disconnect(connection: ProviderConnection): Promise<void>;
}

export const BANKING_PROVIDER = 'BANKING_PROVIDER';
