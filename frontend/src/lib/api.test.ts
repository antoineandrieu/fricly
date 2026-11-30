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
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({ message: 'Household not found' }) });
    await expect(api.getAccounts()).rejects.toMatchObject({ status: 404 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not notify on other 404s', async () => {
    const handler = vi.fn();
    api.setHouseholdNotFoundHandler(handler);
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({ message: 'Account not found' }) });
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
});
