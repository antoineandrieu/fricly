import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DemoPage from './page';

const { getDashboard } = vi.hoisted(() => ({ getDashboard: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { getDashboard } }));
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  BarChart: () => null, Bar: () => null, CartesianGrid: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null,
}));

describe('Public demo', () => {
  it('shows fictional data without authentication or API calls', async () => {
    render(<DemoPage />);
    expect(await screen.findByRole('status', { name: /mode démo/i })).toHaveTextContent('données fictives');
    expect(screen.getByText(/8[\s\u202f]420,00/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revenir à mes données' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à l’accueil' })).toHaveAttribute('href', '/');
    expect(getDashboard).not.toHaveBeenCalled();
  });

  it('uses the brand wordmark, welcome mascot and demo budget icons', () => {
    const { container } = render(<DemoPage />);

    expect(screen.getByRole('link', { name: 'Fricly' }).querySelector('img')).toHaveAttribute('src', '/brand/logos/fricly-clair-480.png');
    expect(container.querySelector('img[src*="bienvenue.png"]')).toBeInTheDocument();
    for (const asset of ['groceries', 'public-transit']) {
      expect(container.querySelector(`section[aria-labelledby="budgets-title"] img[src="/brand/categories/${asset}.svg"]`)).toBeInTheDocument();
    }
  });
});
