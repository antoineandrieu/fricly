import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardLayout from './layout';

const { push, logout } = vi.hoisted(() => ({ push: vi.fn(), logout: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/budgets', useRouter: () => ({ push }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { name: 'Alice Martin' }, loading: false, logout }) }));
vi.mock('@/components/household-selector', () => ({
  HouseholdGate: ({ children }: any) => children,
  HouseholdSelector: () => <button type="button" aria-label="Changer de famille">Famille Martin</button>,
}));
vi.mock('@/contexts/household-context', () => ({ HouseholdProvider: ({ children }: any) => children }));

describe('DashboardLayout sidebar', () => {
  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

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
    expect(sidebar.querySelectorAll('img.nav-icon-ink')).toHaveLength(10);
    expect(sidebar.querySelectorAll('img.nav-icon-paper')).toHaveLength(10);
  });

  it('shows the signed-in user and logs out from the sidebar', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);

    expect(screen.getByText('Alice Martin')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Menu du compte de Alice Martin' }));
    const accountMenu = screen.getByRole('menu', { name: 'Compte' });
    fireEvent.click(within(accountMenu).getByRole('menuitem', { name: 'Se déconnecter' }));
    expect(logout).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith('/login');
  });

  it('persists navigation appearance and applies it to the navigation only', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);

    fireEvent.click(screen.getByRole('button', { name: 'Menu du compte de Alice Martin' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Sombre' }));

    expect(localStorage.getItem('fricly-navigation-appearance')).toBe('dark');
    expect(screen.getByRole('complementary', { name: 'Navigation du tableau de bord' })).toHaveAttribute('data-navigation-theme', 'dark');
  });

  it('collapses the desktop navigation into a labelled icon rail', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);

    const collapse = screen.getByRole('button', { name: 'Réduire la navigation' });
    fireEvent.click(collapse);

    expect(screen.getByRole('complementary', { name: 'Navigation du tableau de bord' })).toHaveAttribute('data-collapsed', 'true');
    expect(screen.getByRole('button', { name: 'Déployer la navigation' })).toBeInTheDocument();
    const rail = screen.getByRole('complementary', { name: 'Navigation du tableau de bord' });
    expect(within(rail).getByRole('link', { name: 'Budgets' })).toHaveAttribute('data-tooltip', 'Budgets');
    expect(screen.getByRole('button', { name: 'Changer de famille' })).toBeInTheDocument();
    expect(screen.queryByText('Quotidien')).not.toBeInTheDocument();
  });

  it('uses a distinct mobile bottom navigation with an accessible More sheet', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(mobileNav).getByRole('link', { name: 'Vue d’ensemble' })).toBeInTheDocument();
    fireEvent.click(within(mobileNav).getByRole('button', { name: 'Plus' }));
    const sheet = screen.getByRole('dialog', { name: 'Plus de destinations' });
    expect(within(sheet).getByRole('link', { name: /Comptes/ })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Plus de destinations' })).not.toBeInTheDocument();
    expect(within(mobileNav).getByRole('button', { name: 'Plus' })).toHaveFocus();
  });

  it('keeps keyboard focus inside the open mobile sheet', () => {
    render(<DashboardLayout><p>Contenu</p></DashboardLayout>);
    fireEvent.click(screen.getByRole('button', { name: 'Plus' }));
    const sheet = screen.getByRole('dialog', { name: 'Plus de destinations' });
    const close = within(sheet).getByRole('button', { name: /fermer/i });
    const exit = within(sheet).getByRole('button', { name: /menu du compte/i });

    close.focus();
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(exit).toHaveFocus();

    exit.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(close).toHaveFocus();
  });
});
