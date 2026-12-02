import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardLayout from './layout';

const { push, logout } = vi.hoisted(() => ({ push: vi.fn(), logout: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard', useRouter: () => ({ push }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { name: 'Alice' }, loading: false, logout }) }));
vi.mock('@/components/household-selector', () => ({
  HouseholdProvider: ({ children }: any) => children,
  HouseholdGate: ({ children }: any) => children,
  HouseholdSelector: () => <div><label htmlFor="household">Foyer</label><select id="household"><option>Famille Martin</option></select><a href="/dashboard/family">Gérer la famille</a></div>,
}));

describe('DashboardLayout playful navigation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows French top navigation while keeping Family in the household control', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);

    expect(screen.getByRole('link', { name: 'Vue d’ensemble' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByRole('link', { name: 'Transactions' })).toHaveAttribute('href', '/dashboard/transactions');
    expect(screen.getByRole('link', { name: 'Budgets' })).toHaveAttribute('href', '/dashboard/budgets');
    expect(screen.getByRole('link', { name: 'Comptes' })).toHaveAttribute('href', '/dashboard/accounts');
    expect(screen.getByRole('link', { name: 'Gérer la famille' })).toHaveAttribute('href', '/dashboard/family');
  });

  it('opens the mobile menu and closes it with Escape', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);
    fireEvent.click(screen.getByRole('button', { name: /ouvrir le menu/i }));
    expect(screen.getByRole('dialog', { name: /navigation/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /navigation/i })).not.toBeInTheDocument();
  });
});
