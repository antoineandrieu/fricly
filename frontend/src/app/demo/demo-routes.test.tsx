import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DASHBOARD_ROUTE_PATHS } from '@/lib/dashboard-routes';
import { api } from '@/lib/api';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import DemoLayout from './layout';
import DemoHome from './page';
import TransactionsPage from './transactions/page';
import BudgetsPage from './budgets/page';
import RecurringPage from './recurring/page';
import ForecastPage from './forecast/page';
import ScenariosPage from './scenarios/page';
import SavingsPage from './savings/page';
import PatrimoinePage from './patrimoine/page';
import AccountsPage from './accounts/page';
import FamilyPage from './family/page';

const nav = vi.hoisted(() => ({ pathname: '/demo' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('recharts', () => {
  const Null = () => null;
  return { ResponsiveContainer: ({ children }: any) => <div>{children}</div>, BarChart: Null, Bar: Null, CartesianGrid: Null, XAxis: Null, YAxis: Null, Tooltip: Null, AreaChart: Null, Area: Null, LineChart: Null, Line: Null, Cell: Null, ReferenceLine: Null };
});

const PAGES: Record<string, () => JSX.Element> = {
  '': DemoHome, '/transactions': TransactionsPage, '/budgets': BudgetsPage, '/recurring': RecurringPage, '/forecast': ForecastPage,
  '/scenarios': ScenariosPage, '/savings': SavingsPage, '/patrimoine': PatrimoinePage, '/accounts': AccountsPage, '/family': FamilyPage,
};

type Call = { method: string; url: string; headers: Record<string, string> };
let calls: Call[];
let server: { imported: boolean; sessionReply: object };

const account = { id: 'a1', name: 'Compte courant', displayName: 'Compte courant', type: 'CURRENT', balance: 1200, currency: 'EUR', myRole: 'OWNER', access: [{ userId: 'u1', role: 'OWNER' }] };
const sample = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, accountId: 'a1', description: `Exemple ${i}`, amount: -10, currency: 'EUR', date: '2026-12-01T00:00:00.000Z', category: null }));
const snapshot = { period: '2026-12', balance: null, flows: { income: 0, expenses: 0, currency: 'EUR', unavailable: false }, trends: [], budgets: [], recentTransactions: [], availability: { balance: 'unavailable', flows: 'available', budgets: 'available' } };

function respond(method: string, path: string): { status: number; body: unknown } {
  const p = path.split('?')[0];
  if (p === '/demo/session') return { status: 201, body: { expiresAt: '2026-12-12T10:00:00.000Z', replacedExpiredSession: false, replacedLostSession: false, ...server.sessionReply } };
  if (p === '/demo/import-example') { server.imported = true; return { status: 201, body: { imported: 8, skippedDuplicates: 0, errors: [] } }; }
  if (p === '/demo/me') return { status: 200, body: { id: 'u1', name: 'Démo' } };
  if (p === '/households') return { status: 200, body: [{ id: 'h1', name: 'Foyer démo', role: 'ADMIN' }] };
  if (/^\/households\/h1\/(members|guardians|invites)$/.test(p)) return { status: 200, body: [] };
  if (p === '/accounts') return { status: 200, body: [account] };
  if (p === '/connections') return { status: 200, body: [] };
  if (p === '/transactions') return { status: 200, body: { transactions: server.imported ? sample : [], total: server.imported ? 8 : 0 } };
  if (p === '/categories') return { status: 200, body: [] };
  if (p === '/insights/dashboard') return { status: 200, body: snapshot };
  if (p === '/budgets') return { status: 200, body: [] };
  if (p === '/recurring') return { status: 200, body: { totals: [], series: [], agenda: [], unusual: [] } };
  if (p === '/forecast') return { status: 200, body: { forecasts: [], margins: [] } };
  if (p === '/scenarios') return { status: 200, body: { suggestions: [] } };
  if (p === '/savings') return { status: 200, body: { goal: null, saved: 0, transfers: [] } };
  if (p === '/assets') return { status: 200, body: { accounts: [], assets: [], accountsTotal: 0, assetsTotal: 0, total: 0, history: { points: [{ month: '2026-11', balance: 100, phase: 'past' }, { month: '2026-12', balance: 200, phase: 'now' }], pastChange: 0, futureChange: 0 } } };
  if (p === '/tags') return { status: 200, body: [] };
  return { status: 404, body: { message: 'not found' } };
}

beforeEach(() => {
  calls = [];
  server = { imported: false, sessionReply: {} };
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit = {}) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers as any).forEach((v, k) => { headers[k] = v; });
    calls.push({ method: init.method ?? 'GET', url: String(input), headers });
    const demoPath = String(input).startsWith('/api/demo') ? String(input).slice('/api/demo'.length) : null;
    const { status, body } = demoPath !== null ? respond(init.method ?? 'GET', demoPath) : { status: 500, body: { message: 'unexpected non-demo request' } };
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); cleanup(); });

const mount = async (rel: string) => {
  nav.pathname = `/demo${rel}`;
  const Page = PAGES[rel];
  const view = render(<DemoLayout><Page /></DemoLayout>);
  await screen.findByRole('navigation', { name: 'Navigation principale' });
  await waitFor(() => expect(screen.queryByText(/Chargement|Ouverture/)).not.toBeInTheDocument());
  return view;
};

describe('demo dashboard routes', () => {
  it('has a /demo entrypoint for every dashboard screen, and the manifest lists exactly ten', () => {
    expect(DASHBOARD_ROUTE_PATHS).toHaveLength(10);
    const root = join(__dirname, '..');
    for (const rel of DASHBOARD_ROUTE_PATHS) {
      expect(existsSync(join(root, 'dashboard', rel, 'page.tsx')), `dashboard${rel}`).toBe(true);
      expect(existsSync(join(root, 'demo', rel, 'page.tsx')), `demo${rel}`).toBe(true);
    }
    expect(Object.keys(PAGES).sort()).toEqual([...DASHBOARD_ROUTE_PATHS].sort());
  });

  it.each(DASHBOARD_ROUTE_PATHS)('renders %s anonymously, keeps every link under /demo and never calls production', async (rel) => {
    await mount(rel);
    const hrefs = Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href')!);
    for (const href of hrefs) {
      expect(href.startsWith('/dashboard') || href.startsWith('/register'), href).toBe(false);
    }
    // The only way out to the real app is the banner's sign-in link.
    const logins = Array.from(document.querySelectorAll('a[href="/login"]'));
    expect(logins).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Mode démo' })).toContainElement(logins[0] as HTMLElement);
    const sidebar = screen.getByRole('navigation', { name: 'Navigation principale' });
    const navHrefs = within(sidebar).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(navHrefs).toEqual(DASHBOARD_ROUTE_PATHS.map((r) => `/demo${r}`));
    expect(within(sidebar).getByRole('link', { current: 'page' })).toHaveAttribute('href', `/demo${rel}`);
    expect(screen.queryByRole('button', { name: /se déconnecter/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    for (const c of calls) {
      expect(c.url.startsWith('/api/demo/')).toBe(true);
      expect(c.headers.authorization).toBeUndefined();
      expect(c.headers['x-household-id']).toBeUndefined();
    }
  });

  it('ignores stale production localStorage and leaves it untouched', async () => {
    localStorage.setItem('token', 'prod-token');
    localStorage.setItem('activeHouseholdId', 'prod-household');
    await mount('/budgets');
    expect(calls.every((c) => c.headers.authorization === undefined && c.headers['x-household-id'] === undefined)).toBe(true);
    expect(localStorage.getItem('token')).toBe('prod-token');
    expect(localStorage.getItem('activeHouseholdId')).toBe('prod-household');
  });

  it('opens one session per tab and validates it before any read', async () => {
    await mount('/accounts');
    const urls = calls.map((c) => c.url);
    expect(urls.filter((u) => u.endsWith('/demo/session'))).toHaveLength(1);
    expect(urls[0]).toBe('/api/demo/demo/session');
    expect(urls.indexOf('/api/demo/households')).toBeGreaterThan(0);
  });

  it('shows the expiry notice when a previous workspace expired', async () => {
    server.sessionReply = { replacedExpiredSession: true };
    await mount('/savings');
    expect(await screen.findByText(/a expiré/)).toBeInTheDocument();
  });

  it('imports the bundled sample through the demo adapter and keeps it after a reload', async () => {
    const first = await mount('/transactions');
    expect(screen.queryByRole('button', { name: /importer un csv/i })).not.toBeInTheDocument();
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: /importer l’exemple fricly/i })); });
    expect(await screen.findByText(/8 opérations d’exemple importées/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.url === '/api/demo/demo/import-example')).toBe(true);
    first.unmount();
    await mount('/transactions');
    expect((await screen.findAllByText('Exemple 3')).length).toBeGreaterThan(0);
  });

  it('offers simulated banking and invitations in the demo', async () => {
    await mount('/accounts');
    expect(screen.getByText(/connexion bancaire simulée/i)).toBeInTheDocument();
  });

  it('does not offer the static example toggle on the real overview', async () => {
    await mount('');
    expect(screen.queryByRole('button', { name: /voir un exemple/i })).not.toBeInTheDocument();
  });
});

describe('auth mode stays independent', () => {
  function Probe() {
    const { user, loading } = useAuth();
    return <p>{loading ? 'loading' : user ? `user:${user.name}` : 'anonymous'}</p>;
  }

  it('does not call /auth/me with a stored token under /demo, but does under /dashboard', async () => {
    const me = vi.spyOn(api, 'me').mockResolvedValue({ name: 'Alice' } as any);
    localStorage.setItem('token', 'prod-token');
    nav.pathname = '/demo/budgets';
    const demo = render(<AuthProvider><Probe /></AuthProvider>);
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(me).not.toHaveBeenCalled();
    demo.unmount();
    nav.pathname = '/dashboard';
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(await screen.findByText('user:Alice')).toBeInTheDocument();
    expect(me).toHaveBeenCalledOnce();
    me.mockRestore();
  });

  it('the signed-in client still targets production URLs with its token and household', async () => {
    localStorage.setItem('token', 'prod-token');
    const seen: Array<{ url: string; headers: Headers }> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      seen.push({ url, headers: new Headers(init.headers as any) });
      return new Response('[]', { status: 200 });
    }));
    api.setHouseholdId('h-prod');
    await api.getAccounts();
    api.setHouseholdId(null);
    expect(seen[0].url).toBe('http://localhost:3001/accounts');
    expect(seen[0].headers.get('authorization')).toBe('Bearer prod-token');
    expect(seen[0].headers.get('x-household-id')).toBe('h-prod');
  });
});
