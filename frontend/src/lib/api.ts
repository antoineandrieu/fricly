import type {
  Account, AccountAccessRole, ChildGuardianLink, ConfirmCsvRow, CreatedHouseholdInvite, CsvColumnMapping, CsvImportResult,
  CsvPreview, DashboardSnapshot, HouseholdInvite, HouseholdMember, HouseholdSummary, InvitableRole,
} from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export type ApiMode = 'app' | 'demo';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * One instance per transport. The signed-in app uses the shared `api` singleton (token in
 * localStorage, absolute API URL). The public demo creates its own DemoApiClient (see demo-api.ts)
 * and hands it to the screens through ApiProvider, so neither mode can leak into the other.
 */
export class ApiClient {
  readonly mode: ApiMode = 'app';
  protected token: string | null = null;
  protected householdId: string | null = null;
  private householdNotFoundHandler: (() => void) | null = null;

  constructor(protected readonly baseUrl: string = API_URL) {}

  setHouseholdNotFoundHandler(handler: (() => void) | null) {
    this.householdNotFoundHandler = handler;
  }

  /** Only call with an id already validated against the user's households. */
  setHouseholdId(id: string | null) {
    this.householdId = id;
  }

  protected needsHousehold(endpoint: string) {
    return !/^\/(auth|households|invites)(\/|\?|$)/.test(endpoint);
  }

  setToken(token: string) {
    this.token = token;
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', token);
    }
  }

  getToken(): string | null {
    if (this.token) return this.token;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('token');
    }
    return null;
  }

  clearToken() {
    this.token = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('activeHouseholdId');
    }
    this.householdId = null;
  }

  protected async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers: HeadersInit = {
      // The browser must set the multipart boundary itself.
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(this.householdId && this.needsHousehold(endpoint) ? { 'X-Household-Id': this.householdId } : {}),
      ...options.headers,
    };

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Request failed' }));
      const message = error.message || 'Request failed';
      if (response.status === 404 && message === 'Foyer introuvable.' && this.needsHousehold(endpoint)) {
        this.householdNotFoundHandler?.();
      }
      throw new ApiError(message, response.status);
    }

    if (response.status === 204) return undefined as T;
    return response.json();
  }

  // Auth
  async register(email: string, password: string, name: string) {
    const result = await this.request<{ user: any; token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
    this.setToken(result.token);
    return result;
  }

  async login(email: string, password: string) {
    const result = await this.request<{ user: any; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.setToken(result.token);
    return result;
  }

  async me() {
    return this.request<any>('/auth/me');
  }

  logout() {
    this.clearToken();
  }

  // Households
  async getHouseholds() {
    return this.request<HouseholdSummary[]>('/households');
  }

  async getHouseholdMembers(id: string) {
    return this.request<HouseholdMember[]>(`/households/${id}/members`);
  }

  async getHouseholdGuardians(id: string) {
    return this.request<ChildGuardianLink[]>(`/households/${id}/guardians`);
  }

  async getHouseholdInvites(id: string) {
    return this.request<HouseholdInvite[]>(`/households/${id}/invites`);
  }

  /** Returns a created invite (with one-time raw token) or the member directly added when the user already exists. */
  async createHouseholdInvite(id: string, data: { email: string; role: InvitableRole }) {
    return this.request<CreatedHouseholdInvite | HouseholdMember>(`/households/${id}/invites`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async revokeHouseholdInvite(id: string, inviteId: string) {
    return this.request<any>(`/households/${id}/invites/${inviteId}`, { method: 'DELETE' });
  }

  async acceptInvite(token: string) {
    return this.request<HouseholdMember>(`/invites/${encodeURIComponent(token)}/accept`, { method: 'POST' });
  }

  async setChildGuardian(id: string, childUserId: string, guardianUserId: string) {
    return this.request<any>(`/households/${id}/children/${childUserId}/guardians`, {
      method: 'POST',
      body: JSON.stringify({ guardianUserId }),
    });
  }

  async removeChildGuardian(id: string, childUserId: string, guardianUserId: string) {
    return this.request<any>(`/households/${id}/children/${childUserId}/guardians/${guardianUserId}`, { method: 'DELETE' });
  }

  async getHousehold(id: string) {
    return this.request<any>(`/households/${id}`);
  }

  async createHousehold(name: string) {
    return this.request<any>('/households', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  }

  // Accounts
  async getAccounts() {
    return this.request<Account[]>('/accounts');
  }

  async getAccount(id: string) {
    return this.request<any>(`/accounts/${id}`);
  }

  async grantAccountAccess(accountId: string, userId: string, role: AccountAccessRole) {
    return this.request<any>(`/accounts/${accountId}/access`, {
      method: 'POST',
      body: JSON.stringify({ userId, role }),
    });
  }

  async changeAccountAccess(accountId: string, userId: string, role: AccountAccessRole) {
    return this.request<any>(`/accounts/${accountId}/access/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  }

  async revokeAccountAccess(accountId: string, userId: string) {
    return this.request<any>(`/accounts/${accountId}/access/${userId}`, { method: 'DELETE' });
  }

  // Transactions
  async getTransactions(params?: {
    accountId?: string;
    categoryId?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) query.set(k, String(v));
      });
    }
    return this.request<{ transactions: any[]; total: number }>(`/transactions?${query}`);
  }

  async previewCsvImport(file: File, accountId: string, mapping?: CsvColumnMapping) {
    const form = new FormData();
    form.append('accountId', accountId);
    if (mapping) form.append('mapping', JSON.stringify(mapping));
    form.append('file', file);
    return this.request<CsvPreview>('/transactions/import/preview', { method: 'POST', body: form });
  }

  async confirmCsvImport(accountId: string, rows: ConfirmCsvRow[]) {
    return this.request<CsvImportResult>('/transactions/import/confirm', {
      method: 'POST',
      body: JSON.stringify({ accountId, rows }),
    });
  }

  async createTransaction(data: {
    accountId: string;
    amount: number;
    description: string;
    merchantName?: string;
    date: string;
    categoryId?: string;
  }) {
    return this.request<any>('/transactions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateTransactionCategory(id: string, categoryId: string | null) {
    return this.request<any>(`/transactions/${id}/category`, {
      method: 'PATCH',
      body: JSON.stringify({ categoryId }),
    });
  }

  // Categories
  async getCategories() {
    return this.request<any[]>('/categories');
  }

  async createCategory(data: { name: string; icon?: string; color?: string }) {
    return this.request<any>('/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Tags
  async getTags() {
    return this.request<any[]>('/tags');
  }

  async createTag(name: string) {
    return this.request<any>('/tags', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  }

  // Budgets
  async getBudgets() {
    return this.request<any[]>('/budgets');
  }

  async getBudgetSuggestion(params: { categoryId: string; period: string; startDate: string }) {
    const query = new URLSearchParams(params);
    return this.request<{ amount: number; from: string; to: string; label: string }>(`/budgets/suggestion?${query}`);
  }

  async getBudget(id: string) {
    return this.request<any>(`/budgets/${id}`);
  }

  async createBudget(data: {
    categoryId: string;
    amount: number;
    period: string;
    startDate: string;
    endDate?: string;
  }) {
    return this.request<any>('/budgets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateBudget(id: string, data: any) {
    return this.request<any>(`/budgets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async getSavings() {
    return this.request<{
      goal: { id: string; name: string; targetAmount: number } | null;
      achievement?: { id: string } | null;
      saved: number;
      transfers: Array<{ id: string; date: string; description: string | null; merchantName: string | null; amount: number; direction: 'in' | 'out' }>;
    }>('/savings');
  }

  async saveSavingsGoal(data: { name: string; targetAmount: number }) {
    return this.request<any>('/savings', { method: 'PUT', body: JSON.stringify(data) });
  }

  async deleteSavingsGoal() {
    return this.request<void>('/savings', { method: 'DELETE' });
  }

  async getRecurring() {
    return this.request<{
      totals: Array<{ currency: string; monthlyTotal: number; annualTotal: number }>;
      series: Array<{
        key: string;
        label: string;
        cadence: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
        currency: string;
        amount: number;
        monthlyAmount: number;
        annualAmount: number;
        lastDate: string;
        nextDate: string;
        count: number;
        previousAmount: number | null;
      }>;
      agenda: Array<{
        date: string;
        label: string;
        amount: number;
        currency: string;
        direction: 'in' | 'out';
      }>;
      unusual: Array<{
        id: string;
        date: string;
        label: string;
        amount: number;
        currency: string;
        usualAmount: number | null;
      }>;
    }>('/recurring');
  }

  async getForecast() {
    return this.request<{
      forecasts: Array<{
        currency: string;
        openingBalance: number;
        endBalance: number;
        shortfallDate: string | null;
        lowestBalance: number;
        days: Array<{ date: string; balance: number; movements: Array<{ label: string; amount: number }> }>;
      }>;
      margins: Array<{
        currency: string;
        safeToSpend: number | null;
        liquidBalance: number;
        monthlyCommitments: number;
        runwayMonths: number | null;
      }>;
    }>('/forecast');
  }

  async getScenarioSuggestions() {
    return this.request<{
      suggestions: Array<{
        currency: string;
        monthlyIncome: number | null;
        monthlyExpenses: number | null;
        currentSavings: number;
      }>;
    }>('/scenarios');
  }

  async previewScenario(input: {
    monthlyIncome: number;
    monthlyExpenses: number;
    currentSavings: number;
    projectCost: number;
  }) {
    return this.request<{
      monthlyCapacity: number;
      months: Array<{ month: number; without: number; with: number }>;
      withoutEnd: number;
      withEnd: number;
      shortfallMonth: number | null;
      independence: {
        target: number | null;
        withoutMonths: number | null;
        withMonths: number | null;
      };
    }>('/scenarios/preview', { method: 'POST', body: JSON.stringify(input) });
  }

  async getPatrimoine() {
    return this.request<{
      accounts: Array<{ id: string; name: string; type: string; balance: number; currency: string }>;
      assets: Array<{ id: string; name: string; kind: string; amount: number; valuedAt: string }>;
      accountsTotal: number;
      assetsTotal: number;
      total: number;
      history: {
        points: Array<{ month: string; balance: number; phase: 'past' | 'now' | 'future' }>;
        pastChange: number;
        futureChange: number;
      };
    }>('/assets');
  }

  async createAsset(data: { name: string; kind: string; amount: number; valuedAt: string }) {
    return this.request<any>('/assets', { method: 'POST', body: JSON.stringify(data) });
  }

  async updateAsset(id: string, data: { name: string; kind: string; amount: number; valuedAt: string }) {
    return this.request<any>(`/assets/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
  }

  async deleteAsset(id: string) {
    return this.request<void>(`/assets/${id}`, { method: 'DELETE' });
  }

  async deleteBudget(id: string) {
    return this.request<void>(`/budgets/${id}`, {
      method: 'DELETE',
    });
  }

  // Insights
  async getOverview() {
    return this.request<any>('/insights/overview');
  }

  async getDashboard(month: string) {
    return this.request<DashboardSnapshot>(`/insights/dashboard?month=${encodeURIComponent(month)}`);
  }

  async getInsights() {
    return this.request<any[]>('/insights');
  }

  async getTrends(months?: number) {
    const query = months ? `?months=${months}` : '';
    return this.request<any[]>(`/insights/trends${query}`);
  }

  // Connections
  async getConnections() {
    return this.request<any[]>('/connections');
  }

  async startConnection() {
    return this.request<{ id: string; status: string; authorizationUrl: string | null }>('/connections', { method: 'POST' });
  }

  async completeConnection(code: string, state: string) {
    return this.request<{ connectionId: string; status: string; accountsCreated?: number; accountsSkipped?: number }>('/connections/callback', {
      method: 'POST',
      body: JSON.stringify({ code, state }),
    });
  }

  async disconnectConnection(id: string) {
    return this.request<any>(`/connections/${id}`, {
      method: 'DELETE',
    });
  }

  async syncConnection(id: string) {
    return this.request<any>(`/connections/${id}/sync`, {
      method: 'POST',
    });
  }
}

export const api = new ApiClient();