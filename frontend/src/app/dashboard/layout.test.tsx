import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardLayout from './layout';

const { push, logout } = vi.hoisted(() => ({ push: vi.fn(), logout: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/budgets', useRouter: () => ({ push }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { name: 'Alice Martin' }, loading: false, logout }) }));
vi.mock('@/components/household-selector', () => ({
  HouseholdGate: ({ children }: any) => children,
  HouseholdSelector: () => <div><label htmlFor="household">Famille active</label><select id="household"><option>Famille Martin</option></select></div>,
}));
vi.mock('@/contexts/household-context', () => ({ HouseholdProvider: ({ children }: any) => children }));

describe('DashboardLayout sidebar', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('offers a labelled sidebar with every section, marking the current page', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);
    const sidebar = screen.getByRole('navigation', { name: 'Navigation principale' });

    expect(within(sidebar).getByRole('link', { name: /Vue d’ensemble/ })).toHaveAttribute('href', '/dashboard');
    expect(within(sidebar).getByRole('link', { name: /Opérations/ })).toHaveAttribute('href', '/dashboard/transactions');
    expect(within(sidebar).getByRole('link', { name: /Budgets/ })).toHaveAttribute('href', '/dashboard/budgets');
    expect(within(sidebar).getByRole('link', { name: /Dépenses régulières/ })).toHaveAttribute('href', '/dashboard/recurring');
    expect(within(sidebar).getByRole('link', { name: /Prévision/ })).toHaveAttribute('href', '/dashboard/forecast');
    expect(within(sidebar).getByRole('link', { name: /Scénario/ })).toHaveAttribute('href', '/dashboard/scenarios');
    expect(within(sidebar).getByRole('link', { name: /Épargne/ })).toHaveAttribute('href', '/dashboard/savings');
    expect(within(sidebar).getByRole('link', { name: /Patrimoine/ })).toHaveAttribute('href', '/dashboard/patrimoine');
    expect(within(sidebar).getByRole('link', { name: /Comptes/ })).toHaveAttribute('href', '/dashboard/accounts');
    expect(within(sidebar).getByRole('link', { name: /Famille/ })).toHaveAttribute('href', '/dashboard/family');
    expect(within(sidebar).getByRole('link', { name: /Budgets/ })).toHaveAttribute('aria-current', 'page');
    expect(within(sidebar).getByRole('link', { name: /Opérations/ })).not.toHaveAttribute('aria-current');
    expect(within(sidebar).getByText('Quotidien')).toBeInTheDocument();
    expect(within(sidebar).getByText('Projets')).toBeInTheDocument();
    expect(within(sidebar).getByText('Foyer')).toBeInTheDocument();
    expect(within(sidebar).queryByText('Le mois')).not.toBeInTheDocument();
    expect(sidebar.querySelectorAll('img')).toHaveLength(10);
  });

  it('shows the signed-in user and logs out from the sidebar', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);

    expect(screen.getByText('Alice Martin')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(logout).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith('/login');
  });

  it('opens the same navigation in a mobile drawer and closes it with Escape or a link', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);
    fireEvent.click(screen.getByRole('button', { name: /ouvrir le menu/i }));
    const drawer = screen.getByRole('dialog', { name: /navigation/i });
    expect(drawer).toHaveClass('motion-from-left');
    expect(within(drawer).getByRole('link', { name: /Comptes/ })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /navigation/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ouvrir le menu/i })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: /ouvrir le menu/i }));
    fireEvent.click(within(screen.getByRole('dialog', { name: /navigation/i })).getByRole('link', { name: /Budgets/ }));
    expect(screen.queryByRole('dialog', { name: /navigation/i })).not.toBeInTheDocument();
  });

  it('keeps keyboard focus inside the open mobile navigation', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);
    fireEvent.click(screen.getByRole('button', { name: /ouvrir le menu/i }));
    const drawer = screen.getByRole('dialog', { name: /navigation/i });
    expect(drawer).toHaveClass('motion-from-left');
    const close = within(drawer).getByRole('button', { name: /fermer le menu/i });
    const exit = within(drawer).getByRole('button', { name: /se déconnecter/i });

    close.focus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(exit).toHaveFocus();

    exit.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(close).toHaveFocus();
  });
});
