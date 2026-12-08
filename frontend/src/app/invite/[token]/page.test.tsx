import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import InvitePage from './page';

const { api, router, auth, household } = vi.hoisted(() => ({
  api: { acceptInvite: vi.fn() },
  router: { push: vi.fn(), replace: vi.fn() },
  auth: { user: { id: 'u1', name: 'Bob' } as any, loading: false },
  household: { refreshHouseholds: vi.fn() },
}));
vi.mock('@/lib/api', () => ({ api }));
vi.mock('next/navigation', () => ({ useRouter: () => router, useParams: () => ({ token: 'tok-123' }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('@/contexts/household-context', () => ({ useHousehold: () => household }));

describe('InvitePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { id: 'u1', name: 'Bob' };
    auth.loading = false;
    household.refreshHouseholds.mockResolvedValue(undefined);
  });

  it('redirects unauthenticated visitors to login with a next param', async () => {
    auth.user = null;
    render(<InvitePage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login?next=%2Finvite%2Ftok-123'));
    expect(api.acceptInvite).not.toHaveBeenCalled();
  });

  it('waits for auth to finish loading', () => {
    auth.loading = true;
    auth.user = null;
    render(<InvitePage />);
    expect(router.replace).not.toHaveBeenCalled();
    expect(api.acceptInvite).not.toHaveBeenCalled();
  });

  it('accepts once, activates the joined household and opens the family page', async () => {
    api.acceptInvite.mockResolvedValue({ id: 'm1', householdId: 'h-new', userId: 'u1', role: 'MEMBER' });
    render(<InvitePage />);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/dashboard/family'));
    expect(api.acceptInvite).toHaveBeenCalledTimes(1);
    expect(api.acceptInvite).toHaveBeenCalledWith('tok-123');
    expect(household.refreshHouseholds).toHaveBeenCalledWith('h-new');
  });

  it('does not double-accept under strict mode', async () => {
    const { StrictMode } = await import('react');
    api.acceptInvite.mockResolvedValue({ id: 'm1', householdId: 'h-new', userId: 'u1', role: 'MEMBER' });
    render(<StrictMode><InvitePage /></StrictMode>);
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(api.acceptInvite).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Cette invitation est expirée, déjà utilisée ou révoquée. Demandez-en une nouvelle à un administrateur.', /expirée|déjà utilisée|révoquée/i],
    ["Cette invitation a été envoyée à une autre adresse e-mail. Connectez-vous avec le compte invité.", /autre adresse e-mail/i],
  ])('shows a clear error for %s', async (message, expected) => {
    api.acceptInvite.mockRejectedValue(new Error(message));
    render(<InvitePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
    expect(router.push).not.toHaveBeenCalled();
  });
});
