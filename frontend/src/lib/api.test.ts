import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const fetchMock = vi.fn();

function headersOf(callIndex = 0): Record<string, string> {
  return fetchMock.mock.calls[callIndex][1].headers as Record<string, string>;
}

describe('ApiClient X-Household-Id', () => {
  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => [] });
    vi.stubGlobal('fetch', fetchMock);
    api.setHouseholdId('h1');
  });
  afterEach(() => {
    api.setHouseholdId(null);
    api.setHouseholdNotFoundHandler(null);
    vi.unstubAllGlobals();
  });

  it.each([
    ['accounts', () => api.getAccounts()],
    ['transactions', () => api.getTransactions({ limit: 5 })],
    ['insights', () => api.getOverview()],
    ['connections', () => api.getConnections()],
    ['tags', () => api.getTags()],
    ['budgets', () => api.getBudgets()],
    ['categories', () => api.getCategories()],
    ['account access', () => api.grantAccountAccess('a1', 'u1', 'VIEWER')],
  ])('attaches the header on %s', async (_name, call) => {
    await call();
    expect(headersOf()['X-Household-Id']).toBe('h1');
  });

  it.each([
    ['households list', () => api.getHouseholds()],
    ['household members', () => api.getHouseholdMembers('h1')],
    ['invite accept', () => api.acceptInvite('tok')],
    ['login', () => api.login('a@b.fr', 'x')],
    ['me', () => api.me()],
  ])('does not attach the header on %s', async (_name, call) => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ token: 't', user: {} }) });
    await call();
    expect(headersOf()).not.toHaveProperty('X-Household-Id');
  });

  it('sends no header when no household is selected', async () => {
    api.setHouseholdId(null);
    await api.getAccounts();
    expect(headersOf()).not.toHaveProperty('X-Household-Id');
  });

  it('notifies the handler and exposes the status on a stale household 404', async () => {
    const handler = vi.fn();
    api.setHouseholdNotFoundHandler(handler);
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({ message: 'Foyer introuvable.' }) });
    await expect(api.getAccounts()).rejects.toMatchObject({ status: 404 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not notify on other 404s', async () => {
    const handler = vi.fn();
    api.setHouseholdNotFoundHandler(handler);
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({ message: 'Compte introuvable.' }) });
    await expect(api.getAccounts()).rejects.toMatchObject({ status: 404 });
    expect(handler).not.toHaveBeenCalled();
  });

  it('clears the household id and stored selection on logout', async () => {
    localStorage.setItem('activeHouseholdId', 'h1');
    api.logout();
    await api.getAccounts();
    expect(headersOf()).not.toHaveProperty('X-Household-Id');
    expect(localStorage.getItem('activeHouseholdId')).toBeNull();
  });

  describe('CSV import', () => {
    const file = new File(['Date,Description,Amount\n2026-01-31,Coffee,-4.50\n'], 'statement.csv', { type: 'text/csv' });
    const preview = { detectedMapping: null, headers: [], rows: [], totalRows: 0 };

    it('previews with multipart FormData, the auth token and the household header, without a JSON content type', async () => {
      api.setToken('tok');
      fetchMock.mockResolvedValue({ ok: true, json: async () => preview });
      const mapping = { dateColumn: 'Date', descriptionColumn: 'Description', amountColumn: 'Amount', dateFormat: 'DMY' as const };

      await expect(api.previewCsvImport(file, 'acc-1', mapping)).resolves.toEqual(preview);

      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toMatch(/\/transactions\/import\/preview$/);
      expect(init.method).toBe('POST');
      expect(init.body).toBeInstanceOf(FormData);
      const form = init.body as FormData;
      expect(form.get('accountId')).toBe('acc-1');
      expect(form.get('file')).toBeInstanceOf(File);
      expect(JSON.parse(String(form.get('mapping')))).toEqual(mapping);
      expect(init.headers['X-Household-Id']).toBe('h1');
      expect(init.headers.Authorization).toBe('Bearer tok');
      expect(init.headers).not.toHaveProperty('Content-Type');
    });

    it('omits the mapping field when none is given', async () => {
      fetchMock.mockResolvedValue({ ok: true, json: async () => preview });
      await api.previewCsvImport(file, 'acc-1');
      expect((fetchMock.mock.calls[0][1].body as FormData).has('mapping')).toBe(false);
    });

    it('confirms with typed JSON rows only, never the file', async () => {
      const rows = [{ rowNumber: 2, date: '2026-01-31', description: 'Coffee', amountCents: -450, occurrence: 0 }];
      fetchMock.mockResolvedValue({ ok: true, json: async () => ({ imported: 1, skippedDuplicates: 0, errors: [] }) });

      await expect(api.confirmCsvImport('acc-1', rows)).resolves.toEqual({ imported: 1, skippedDuplicates: 0, errors: [] });

      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toMatch(/\/transactions\/import\/confirm$/);
      expect(init.headers['Content-Type']).toBe('application/json');
      expect(init.headers['X-Household-Id']).toBe('h1');
      expect(JSON.parse(init.body)).toEqual({ accountId: 'acc-1', rows });
    });

    it('surfaces the API error message and status on failure', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ message: 'CSV file is too large' }) });
      await expect(api.previewCsvImport(file, 'acc-1')).rejects.toMatchObject({ message: 'CSV file is too large', status: 400 });
    });
  });
});
