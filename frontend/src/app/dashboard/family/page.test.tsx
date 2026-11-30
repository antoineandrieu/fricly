import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FamilyPage from './page';

const { api, household, auth } = vi.hoisted(() => ({
  api: {
    getHouseholdMembers: vi.fn(), getHouseholdGuardians: vi.fn(), getHouseholdInvites: vi.fn(),
    createHouseholdInvite: vi.fn(), revokeHouseholdInvite: vi.fn(),
    setChildGuardian: vi.fn(), removeChildGuardian: vi.fn(),
  },
  household: { activeHouseholdId: 'h1' as string | null, loading: false },
  auth: { user: { id: 'admin-1', name: 'Alice' } },
}));
vi.mock('@/lib/api', () => ({ api }));
vi.mock('@/contexts/household-context', () => ({ useHousehold: () => household }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));

const members = [
  { id: 'm1', userId: 'admin-1', role: 'ADMIN', user: { id: 'admin-1', name: 'Alice', email: 'a@x.fr' } },
  { id: 'm2', userId: 'kid-1', role: 'CHILD', user: { id: 'kid-1', name: 'Léo', email: 'l@x.fr' } },
];

describe('FamilyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    auth.user = { id: 'admin-1', name: 'Alice' };
    api.getHouseholdMembers.mockResolvedValue(members);
    api.getHouseholdGuardians.mockResolvedValue([{ childUserId: 'kid-1', guardianUserId: 'admin-1' }]);
    api.getHouseholdInvites.mockResolvedValue([{ id: 'i1', email: 'new@x.fr', role: 'MEMBER', expiresAt: '2030-01-01T00:00:00Z', createdAt: '2029-12-25T00:00:00Z' }]);
  });

  it('lists members, roles, guardians and pending invitations', async () => {
    render(<FamilyPage />);
    await screen.findByText('Léo');
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Enfant')).toBeInTheDocument();
    expect(screen.getByText(/tuteur.*Alice/i)).toBeInTheDocument();
    expect(screen.getByText('new@x.fr')).toBeInTheDocument();
    expect(api.getHouseholdMembers).toHaveBeenCalledWith('h1');
  });

  it('hides management actions from non-admins and does not request invitations', async () => {
    auth.user = { id: 'kid-1', name: 'Léo' };
    render(<FamilyPage />);
    await screen.findByText('Léo');
    expect(screen.queryByRole('button', { name: /inviter/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /révoquer/i })).not.toBeInTheDocument();
    expect(api.getHouseholdInvites).not.toHaveBeenCalled();
  });

  it('shows the raw invite link once from the creation response and never persists it', async () => {
    api.createHouseholdInvite.mockResolvedValue({ id: 'i2', email: 'zoe@x.fr', role: 'CHILD', expiresAt: '2030-01-01T00:00:00Z', token: 'RAW-TOKEN-123' });
    const { unmount } = render(<FamilyPage />);
    await screen.findByText('Léo');

    fireEvent.change(screen.getByLabelText(/e-?mail/i), { target: { value: 'zoe@x.fr' } });
    fireEvent.change(screen.getByLabelText(/rôle/i), { target: { value: 'CHILD' } });
    fireEvent.click(screen.getByRole('button', { name: /inviter/i }));

    expect(await screen.findByDisplayValue(/RAW-TOKEN-123/)).toBeInTheDocument();
    expect(api.createHouseholdInvite).toHaveBeenCalledWith('h1', { email: 'zoe@x.fr', role: 'CHILD' });
    expect(JSON.stringify({ ...localStorage })).not.toContain('RAW-TOKEN-123');

    unmount();
    render(<FamilyPage />);
    await screen.findByText('Léo');
    expect(screen.queryByDisplayValue(/RAW-TOKEN-123/)).not.toBeInTheDocument();
  });

  it('reports an existing user added directly without a link', async () => {
    api.createHouseholdInvite.mockResolvedValue({ id: 'm3', userId: 'u3', role: 'MEMBER', user: { id: 'u3', name: 'Bob', email: 'bob@x.fr' } });
    render(<FamilyPage />);
    await screen.findByText('Léo');
    fireEvent.change(screen.getByLabelText(/e-?mail/i), { target: { value: 'bob@x.fr' } });
    fireEvent.click(screen.getByRole('button', { name: /inviter/i }));
    expect(await screen.findByText(/ajouté/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /lien/i })).not.toBeInTheDocument();
  });

  it('revokes a pending invitation as admin', async () => {
    api.revokeHouseholdInvite.mockResolvedValue({});
    render(<FamilyPage />);
    const row = (await screen.findByText('new@x.fr')).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: /révoquer/i }));
    await waitFor(() => expect(api.revokeHouseholdInvite).toHaveBeenCalledWith('h1', 'i1'));
  });

  it('lets an admin add a guardian to a child', async () => {
    api.setChildGuardian.mockResolvedValue({});
    api.getHouseholdMembers.mockResolvedValue([...members, { id: 'm4', userId: 'admin-2', role: 'ADMIN', user: { id: 'admin-2', name: 'Bruno', email: 'b@x.fr' } }]);
    render(<FamilyPage />);
    await screen.findByText('Léo');
    fireEvent.change(screen.getByLabelText(/ajouter un tuteur pour Léo/i), { target: { value: 'admin-2' } });
    fireEvent.click(screen.getByRole('button', { name: /ajouter le tuteur/i }));
    await waitFor(() => expect(api.setChildGuardian).toHaveBeenCalledWith('h1', 'kid-1', 'admin-2'));
  });
});
