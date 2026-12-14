import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from './page';

const { api } = vi.hoisted(() => ({ api: { getDashboard: vi.fn() } }));
vi.mock('@/lib/api', () => ({ api }));
vi.mock('recharts', () => {
  const Pass = ({ children }: any) => <div>{children}</div>;
  return { ResponsiveContainer: Pass, BarChart: Pass, Bar: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null, CartesianGrid: () => null };
});

const snapshot = (over: any = {}) => ({
  period: '2026-12',
  balance: { amount: 8420, currency: 'EUR', asOf: null },
  flows: { income: 0, expenses: 3275, currency: 'EUR', unavailable: false },
  trends: [{ month: '2026-12', income: 0, expenses: 3275, currency: 'EUR' }],
  budgets: [{ id: 'b1', categoryId: 'c1', categoryName: 'Courses', spent: 485, limit: 600, currency: 'EUR', status: 'ON_TRACK' }],
  recentTransactions: [{ id: 't1', accountId: 'a', description: 'Boulangerie', amount: -4.5, currency: 'EUR', date: '2026-12-01T00:00:00.000Z', category: { name: 'Pain' } }],
  availability: { balance: 'available', flows: 'available', budgets: 'available' },
  ...over,
});

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T10:00:00Z') });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('shows balance, a real zero income, budgets and signed transactions', async () => {
    api.getDashboard.mockResolvedValue(snapshot());
    render(<DashboardPage />);
    await waitFor(() => expect(screen.getByText(/8[\s\u202f]420,00/)).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Vue d’ensemble' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Revenus' })).getByText(/^0,00\s?€/)).toBeInTheDocument();
    expect(screen.getByText('Courses')).toBeInTheDocument();
    expect(screen.getByText('Dans le budget')).toBeInTheDocument();
    expect(screen.getByText('Boulangerie')).toBeInTheDocument();
    expect(screen.getByText(/les dépenses dépassent les revenus/i)).toBeInTheDocument();
    expect(screen.getByText(/-4,50/)).toBeInTheDocument();
    expect(api.getDashboard).toHaveBeenCalledWith('2026-12');
  });

  it('keeps a stale balance on screen with its date', async () => {
    api.getDashboard.mockResolvedValue(snapshot({
      balance: { amount: 8420, currency: 'EUR', asOf: new Date(2026, 10, 1, 12).toISOString(), stale: true },
    }));
    render(<DashboardPage />);
    await waitFor(() => expect(screen.getByText(/8[\s\u202f]420,00/)).toBeInTheDocument());
    expect(screen.getByText('Synchronisation ancienne, mise à jour le 01/11/2026.')).toBeInTheDocument();
  });

  it('marks unavailable flows instead of showing zero', async () => {
    api.getDashboard.mockResolvedValue(snapshot({ flows: { income: 0, expenses: 0, currency: 'EUR', unavailable: true }, availability: { balance: 'available', flows: 'unavailable', budgets: 'available' } }));
    render(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByText('Pas disponible pour le moment.').length).toBeGreaterThan(0));
    expect(screen.queryByText(/ce mois-ci/i)).not.toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    api.getDashboard.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(snapshot());
    render(<DashboardPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(screen.getByText('Boulangerie')).toBeInTheDocument());
  });

  it('keeps the previous data visible while the next requested month loads', async () => {
    api.getDashboard.mockResolvedValueOnce(snapshot()).mockImplementationOnce(() => new Promise(() => {}));
    render(<DashboardPage />);
    await screen.findByText('Boulangerie');
    fireEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(screen.getByText('Boulangerie')).toBeInTheDocument();
    expect(screen.getByText(/chargement de novembre 2026/i)).toHaveAttribute('role', 'status');
  });

  it('requests the selected month', async () => {
    api.getDashboard.mockResolvedValue(snapshot());
    render(<DashboardPage />);
    await screen.findByText('Boulangerie');
    fireEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    await waitFor(() => expect(api.getDashboard).toHaveBeenLastCalledWith('2026-11'));
  });

  it('shows clearly marked fictional data in demo mode without calling the API', async () => {
    api.getDashboard.mockResolvedValue(snapshot());
    render(<DashboardPage />);
    await screen.findByText('Boulangerie');
    api.getDashboard.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Voir un exemple' }));

    expect(screen.getByRole('status', { name: /mode démo/i })).toHaveTextContent('données fictives');
    expect(screen.getByText(/8[\s\u202f]420,00/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Revenus' })).getByText(/4[\s\u202f]850,00/)).toBeInTheDocument();
    expect(screen.getByText(/485,00.*600,00/)).toBeInTheDocument();
    expect(screen.queryByText('Boulangerie')).not.toBeInTheDocument();
    expect(api.getDashboard).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Revenir à mes données' }));
    expect(await screen.findByText('Boulangerie')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: /mode démo/i })).not.toBeInTheDocument();
  });
});
