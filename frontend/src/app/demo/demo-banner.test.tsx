import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DemoLayout from './layout';
import BudgetsPage from './budgets/page';

vi.mock('next/navigation', () => ({ usePathname: () => '/demo/budgets', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

type Call = { method: string; url: string; body?: string };
let calls: Call[];
let budgets: Array<{ id: string; amount: number }>;
let initial: typeof budgets;
let resetFails: number;
let sessionReply: object;

const budget = (b: { id: string; amount: number }) => ({ id: b.id, householdId: 'h1', categoryId: 'c1', amount: b.amount, period: 'MONTHLY', startDate: '2026-12-01', endDate: null, isActive: true, category: { id: 'c1', name: 'Courses', icon: '🛒', color: '#fff', type: 'DEBIT' } });

beforeEach(() => {
  calls = [];
  initial = [{ id: 'b1', amount: 400 }];
  budgets = [...initial];
  resetFails = 0;
  sessionReply = {};
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = String(input).replace('/api/demo', '').split('?')[0];
    calls.push({ method, url: path, body: typeof init.body === 'string' ? init.body : undefined });
    const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (path === '/demo/session') return json(201, { expiresAt: '2026-12-12T10:00:00.000Z', replacedExpiredSession: false, replacedLostSession: false, ...sessionReply });
    if (path === '/demo/me') return json(200, { id: 'u1', name: 'Démo' });
    if (path === '/households') return json(200, [{ id: 'h1', name: 'Foyer démo' }]);
    if (path === '/demo/reset') {
      if (resetFails > 0) { resetFails -= 1; return json(500, { message: 'boom' }); }
      budgets = [...initial];
      return json(204, null);
    }
    if (path === '/budgets') return json(200, budgets.map(budget));
    if (path === '/categories') return json(200, []);
    return json(404, { message: 'nf' });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); cleanup(); });

const mount = async () => {
  render(<DemoLayout><BudgetsPage /></DemoLayout>);
  await screen.findByText('Courses');
};
const resets = () => calls.filter((c) => c.url === '/demo/reset');
const openDialog = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser la démo' }));
  return screen.findByRole('dialog', { name: /réinitialiser la démo/i });
};

describe('demo banner', () => {
  it('stays visible on every screen, says the data is fictional and links to the real login', async () => {
    await mount();
    const banner = screen.getByRole('region', { name: 'Mode démo' });
    expect(banner).toHaveTextContent('Démo · Données fictives');
    expect(within(banner).getByRole('link', { name: 'Se connecter' })).toHaveAttribute('href', '/login');
    expect(within(banner).getByRole('button', { name: 'Réinitialiser la démo' })).toBeInTheDocument();
  });

  it('opens an accessible confirmation that explains what is lost and issues nothing on cancel', async () => {
    await mount();
    const trigger = screen.getByRole('button', { name: 'Réinitialiser la démo' });
    const dialog = await openDialog();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/modifications de cet espace seront perdues/i);
    const cancel = within(dialog).getByRole('button', { name: 'Annuler' });
    expect(cancel).toHaveFocus();

    fireEvent.click(cancel);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(resets()).toHaveLength(0);

    await openDialog();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(resets()).toHaveLength(0);
  });

  it('keeps keyboard focus inside the dialog', async () => {
    await mount();
    const dialog = await openDialog();
    const confirm = within(dialog).getByRole('button', { name: 'Réinitialiser' });
    const cancel = within(dialog).getByRole('button', { name: 'Annuler' });
    confirm.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(cancel).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();
  });

  it('on confirmation resets the workspace, then refetches every visible screen', async () => {
    await mount();
    budgets = [{ id: 'b1', amount: 999 }, { id: 'b2', amount: 5 }];
    const dialog = await openDialog();
    const before = calls.filter((c) => c.url === '/budgets').length;
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Réinitialiser' })); });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(resets()).toHaveLength(1);
    expect(resets()[0]).toMatchObject({ method: 'POST', body: JSON.stringify({ confirm: true }) });
    await waitFor(() => expect(calls.filter((c) => c.url === '/budgets').length).toBe(before + 1));
    expect(await screen.findByRole('status', { name: /réinitialisation/i })).toHaveTextContent('Démo réinitialisée');
    expect(screen.getAllByText('Courses')).toHaveLength(1);
  });

  it('keeps the previous data on failure and offers a retry that works', async () => {
    await mount();
    resetFails = 1;
    budgets = [{ id: 'b1', amount: 999 }, { id: 'b2', amount: 5 }];
    const before = calls.filter((c) => c.url === '/budgets').length;
    let dialog = await openDialog();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Réinitialiser' })); });
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('La réinitialisation n’a pas abouti');
    expect(calls.filter((c) => c.url === '/budgets').length).toBe(before);
    expect(screen.getAllByText('Courses')).toHaveLength(1);

    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Réessayer' })); });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(resets()).toHaveLength(2);
    await waitFor(() => expect(calls.filter((c) => c.url === '/budgets').length).toBe(before + 1));
  });

  it('revalidates a stale tab whenever it becomes active again and refetches', async () => {
    await mount();
    const sessions = () => calls.filter((c) => c.url === '/demo/session').length;
    const before = { sessions: sessions(), budgets: calls.filter((c) => c.url === '/budgets').length };
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(sessions()).toBe(before.sessions + 1));
    await waitFor(() => expect(calls.filter((c) => c.url === '/budgets').length).toBe(before.budgets + 1));
  });

  it('shows the expiry notice and a fresh workspace when the previous one expired while away', async () => {
    await mount();
    sessionReply = { replacedExpiredSession: true };
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByText(/a expiré/)).toBeInTheDocument();
  });
});
