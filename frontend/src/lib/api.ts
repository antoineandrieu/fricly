const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

class ApiClient {
  private token: string | null = null;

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
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Request failed' }));
      throw new Error(error.message || 'Request failed');
    }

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
    return this.request<any[]>('/households');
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
    return this.request<any[]>('/accounts');
  }

  async getAccount(id: string) {
    return this.request<any>(`/accounts/${id}`);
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

  async syncTransactions(accountId: string) {
    return this.request<any>(`/transactions/${accountId}/sync`, {
      method: 'POST',
    });
  }

  async previewCsvImport(data: {
    accountId: string;
    csvContent: string;
    delimiter?: string;
    mapping?: {
      date?: string;
      description?: string;
      amount?: string;
      debit?: string;
      credit?: string;
    };
  }) {
    return this.request<any>('/transactions/import/preview', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async commitCsvImport(data: {
    accountId: string;
    csvContent: string;
    delimiter?: string;
    mapping?: {
      date?: string;
      description?: string;
      amount?: string;
      debit?: string;
      credit?: string;
    };
  }) {
    return this.request<any>('/transactions/import/commit', {
      method: 'POST',
      body: JSON.stringify(data),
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

  async deleteBudget(id: string) {
    return this.request<void>(`/budgets/${id}`, {
      method: 'DELETE',
    });
  }

  // Insights
  async getOverview() {
    return this.request<any>('/insights/overview');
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

  async issueTicket(service: string, account?: { iban: string; currency: string }) {
    return this.request<{ ticket: string; service: string }>('/connections/issue-ticket', {
      method: 'POST',
      body: JSON.stringify({ service, account }),
    });
  }

  async verifyConnection(token: string, ticketId: string) {
    return this.request<any>('/connections/verify', {
      method: 'POST',
      body: JSON.stringify({ token, ticketId }),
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