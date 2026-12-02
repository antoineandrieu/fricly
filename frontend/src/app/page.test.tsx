import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Home from './page';

const { push, auth } = vi.hoisted(() => ({ push: vi.fn(), auth: { user: null as any, loading: false } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));

describe('Landing page', () => {
  beforeEach(() => { vi.clearAllMocks(); auth.user = null; auth.loading = false; });

  it('offers the demo and the sign-in entry points', () => {
    render(<Home />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    const demoLinks = screen.getAllByRole('link', { name: 'Essayer la démo' });
    expect(demoLinks.length).toBeGreaterThan(0);
    for (const link of demoLinks) expect(link).toHaveAttribute('href', '/demo');
    // Login is not open yet: it leads to the demo until NEXT_PUBLIC_LOGIN_ENABLED is true.
    for (const link of screen.getAllByRole('link', { name: 'Se connecter' })) expect(link).toHaveAttribute('href', '/demo');
    expect(push).not.toHaveBeenCalled();
  });

  it('sends a signed-in user straight to the dashboard', () => {
    auth.user = { name: 'Alice' };
    render(<Home />);
    expect(push).toHaveBeenCalledWith('/dashboard');
  });
});
