import { readFileSync } from 'fs';
import jwt from 'jsonwebtoken';

const API_BASE_URL = 'https://api.enablebanking.com';
const MAX_TRANSACTION_PAGES = 20;

export interface EnableBankingCredentials {
  applicationId: string;
  privateKey: string;
}

export interface EnableBankingAccount {
  uid?: string;
  name?: string;
  details?: string;
  product?: string;
  currency?: string;
  cash_account_type?: string;
  account_id?: { iban?: string };
  account_servicer?: { bic_fi?: string };
}

export interface EnableBankingBalance {
  balance_type?: string;
  balance_amount?: { amount?: string; currency?: string };
}

export interface EnableBankingTransaction {
  entry_reference?: string;
  transaction_amount?: { amount?: string; currency?: string };
  credit_debit_indicator?: string;
  status?: string;
  booking_date?: string;
  value_date?: string;
  transaction_date?: string;
  remittance_information?: string[];
  merchant_category_code?: string;
  bank_transaction_code?: { code?: string; sub_code?: string; description?: string };
  creditor?: { name?: string };
  debtor?: { name?: string };
}

export interface EnableBankingSession {
  status?: string;
  accountIds: string[];
  validUntil?: string;
}

export interface EnableBankingAuthStart {
  url: string;
  authorizationId: string;
}

export interface EnableBankingAuthorizedSession {
  sessionId: string;
  validUntil?: string;
}

export interface EnableBankingClient {
  startAuthorization(input: {
    aspspName: string;
    aspspCountry: string;
    state: string;
    redirectUrl: string;
    validUntil: string;
    psuType: 'personal' | 'business';
  }): Promise<EnableBankingAuthStart>;
  authorizeSession(code: string): Promise<EnableBankingAuthorizedSession>;
  getSession(sessionId: string): Promise<EnableBankingSession>;
  getAccount(accountId: string): Promise<EnableBankingAccount>;
  getBalances(accountId: string): Promise<EnableBankingBalance[]>;
  getTransactions(accountId: string, range: { dateFrom: string; dateTo: string }): Promise<EnableBankingTransaction[]>;
  deleteSession(sessionId: string): Promise<void>;
}

interface CredentialsFile {
  applicationId?: string;
  application_id?: string;
  appId?: string;
  privateKey?: string;
  private_key?: string;
  privateKeyPath?: string;
  keyPath?: string;
}

export function loadEnableBankingCredentials(credentialsPath: string): EnableBankingCredentials {
  const raw = JSON.parse(readFileSync(credentialsPath, 'utf8')) as CredentialsFile;
  const applicationId = raw.applicationId || raw.application_id || raw.appId;
  if (!applicationId) throw new Error('Enable Banking credentials require applicationId');

  const inlineKey = raw.privateKey || raw.private_key;
  const keyPath = raw.privateKeyPath || raw.keyPath;
  const privateKey = inlineKey || (keyPath ? readFileSync(keyPath, 'utf8') : '');
  if (!privateKey.trim()) throw new Error('Enable Banking credentials require privateKey or privateKeyPath');

  return { applicationId, privateKey: normalizePem(privateKey) };
}

function normalizePem(value: string): string {
  const trimmed = value.trim();
  return trimmed.includes('-----BEGIN') ? trimmed.replace(/\\n/g, '\n') : trimmed;
}

export function signEnableBankingJwt(credentials: EnableBankingCredentials, nowSeconds = Math.floor(Date.now() / 1000)): string {
  return jwt.sign(
    {
      iss: 'enablebanking.com',
      aud: 'api.enablebanking.com',
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    },
    credentials.privateKey,
    { algorithm: 'RS256', keyid: credentials.applicationId },
  );
}

export class EnableBankingHttpClient implements EnableBankingClient {
  constructor(
    private readonly credentials: EnableBankingCredentials,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly baseUrl = API_BASE_URL,
  ) {
    signEnableBankingJwt(credentials);
  }

  startAuthorization(input: {
    aspspName: string;
    aspspCountry: string;
    state: string;
    redirectUrl: string;
    validUntil: string;
    psuType: 'personal' | 'business';
  }): Promise<EnableBankingAuthStart> {
    return this.request<{ url: string; authorization_id: string }>('POST', '/auth', {
      access: { valid_until: input.validUntil },
      aspsp: { name: input.aspspName, country: input.aspspCountry },
      state: input.state,
      redirect_url: input.redirectUrl,
      psu_type: input.psuType,
      language: 'fr',
    }).then((body) => ({ url: body.url, authorizationId: body.authorization_id }));
  }

  authorizeSession(code: string): Promise<EnableBankingAuthorizedSession> {
    return this.request<{ session_id: string; access?: { valid_until?: string } }>('POST', '/sessions', { code })
      .then((body) => ({ sessionId: body.session_id, validUntil: body.access?.valid_until }));
  }

  async getSession(sessionId: string): Promise<EnableBankingSession> {
    const body = await this.request<{
      status?: string;
      accounts?: string[];
      accounts_data?: Array<{ uid?: string }>;
      access?: { valid_until?: string };
    }>('GET', `/sessions/${encodeURIComponent(sessionId)}`);
    const accountIds = body.accounts?.length
      ? body.accounts
      : (body.accounts_data || []).map((account) => account.uid).filter((uid): uid is string => Boolean(uid));
    return { status: body.status, accountIds, validUntil: body.access?.valid_until };
  }

  getAccount(accountId: string): Promise<EnableBankingAccount> {
    return this.request<EnableBankingAccount>('GET', `/accounts/${encodeURIComponent(accountId)}/details`);
  }

  async getBalances(accountId: string): Promise<EnableBankingBalance[]> {
    const body = await this.request<{ balances?: EnableBankingBalance[] }>('GET', `/accounts/${encodeURIComponent(accountId)}/balances`);
    return body.balances || [];
  }

  async getTransactions(accountId: string, range: { dateFrom: string; dateTo: string }): Promise<EnableBankingTransaction[]> {
    const transactions: EnableBankingTransaction[] = [];
    let continuationKey = '';
    for (let page = 0; page < MAX_TRANSACTION_PAGES; page += 1) {
      const params = new URLSearchParams({
        date_from: range.dateFrom,
        date_to: range.dateTo,
        transaction_status: 'BOOK',
      });
      if (continuationKey) params.set('continuation_key', continuationKey);
      const body = await this.request<{ transactions?: EnableBankingTransaction[]; continuation_key?: string | null }>(
        'GET',
        `/accounts/${encodeURIComponent(accountId)}/transactions?${params.toString()}`,
      );
      transactions.push(...(body.transactions || []));
      if (!body.continuation_key) return transactions;
      continuationKey = body.continuation_key;
    }
    return transactions;
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.request('DELETE', `/sessions/${encodeURIComponent(sessionId)}`, undefined, { allowNotFound: true });
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    options?: { allowNotFound?: boolean },
  ): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${signEnableBankingJwt(this.credentials)}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 404 && options?.allowNotFound) return undefined as T;
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`Enable Banking ${method} ${path.split('?')[0]} failed (${response.status}): ${detail}`);
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }
}
