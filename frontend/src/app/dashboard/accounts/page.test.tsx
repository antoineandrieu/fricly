import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AccountsPage from './page';
import { HouseholdProvider } from '@/contexts/household-context';
import { HouseholdSelector } from '@/components/household-selector';

const { api } = vi.hoisted(() => ({
  api: {
    getHouseholds: vi.fn(), setHouseholdId: vi.fn(), setHouseholdNotFoundHandler: vi.fn(),
    getAccounts: vi.fn(), getConnections: vi.fn(), syncConnection: vi.fn(),
    getHouseholdMembers: vi.fn(), grantAccountAccess: vi.fn(), revokeAccountAccess: vi.fn(),
  },
}));
vi.mock('@/lib/api', () => ({ api }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Alice' } }) }));

const members = [
  { id: 'm1', userId: 'u1', role: 'ADMIN', user: { id: 'u1', name: 'Alice' } },
  { id: 'm2', userId: 'u2', role: 'MEMBER', user: { id: 'u2', name: 'Bob' } },
  { id: 'm3', userId: 'kid', role: 'CHILD', user: { id: 'kid', name: 'Léo' } },
];
const base = { type: 'CURRENT', currency: 'EUR', balance: 10 };
const owner = (userId: string, name: string) => ({ userId, role: 'OWNER', user: { id: userId, name } });
const viewer = (userId: string, name: string) => ({ userId, role: 'VIEWER', user: { id: userId, name } });

function renderPage() {
  return render(<HouseholdProvider><HouseholdSelector /><AccountsPage /></HouseholdProvider>);
}

describe('AccountsPage family sharing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    api.getHouseholds.mockResolvedValue([{ id: 'h1', name: 'Famille' }, { id: 'h2', name: 'Coloc' }]);
    api.getConnections.mockResolvedValue([]);
    api.getHouseholdMembers.mockResolvedValue(members);
    api.getAccounts.mockResolvedValue([
      { ...base, id: 'a-private', name: 'Livret A', myRole: 'OWNER', access: [owner('u1', 'Alice')] },
      { ...base, id: 'a-shared', name: 'Courant', myRole: 'OWNER', access: [owner('u1', 'Alice'), viewer('u2', 'Bob')] },
      { ...base, id: 'a-joint', name: 'Compte joint', myRole: 'OWNER', access: [owner('u1', 'Alice'), owner('u2', 'Bob')] },
      { ...base, id: 'a-child', name: 'Argent de poche', myRole: 'OWNER', access: [owner('kid', 'Léo')] },
      { ...base, id: 'a-viewed', name: 'Compte de Bob', myRole: 'VIEWER', access: [owner('u2', 'Bob'), viewer('u1', 'Alice')] },
    ]);
  });

  const card = (name: string) => screen.getByRole('heading', { name }).closest('[data-testid="account-card"]') as HTMLElement;

  it('renders Privé, Partagé, Joint and Compte enfant badges', async () => {
    renderPage();
    await screen.findByText('Livret A');
    expect(within(card('Livret A')).getByText('Privé')).toBeInTheDocument();
    expect(within(card('Courant')).getByText('Partagé')).toBeInTheDocument();
    expect(within(card('Compte joint')).getByText('Joint')).toBeInTheDocument();
    expect(within(card('Argent de poche')).getByText('Compte enfant')).toBeInTheDocument();
  });

  it('hides share controls from viewers and shows them to owners', async () => {
    renderPage();
    await screen.findByText('Livret A');
    expect(within(card('Compte de Bob')).queryByRole('button', { name: /partager/i })).not.toBeInTheDocument();
    expect(within(card('Livret A')).getByRole('button', { name: /partager/i })).toBeInTheDocument();
  });

  it('opens the sharing dialog defaulting to Privé and grants a named member as viewer', async () => {
    api.grantAccountAccess.mockResolvedValue({});
    renderPage();
    await screen.findByText('Livret A');
    fireEvent.click(within(card('Livret A')).getByRole('button', { name: /partager/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Privé')).toBeChecked();
    fireEvent.click(within(dialog).getByLabelText('Membres choisis'));
    fireEvent.click(within(dialog).getByLabelText('Bob'));
    fireEvent.click(within(dialog).getByRole('button', { name: /enregistrer/i }));

    await waitFor(() => expect(api.grantAccountAccess).toHaveBeenCalledWith('a-private', 'u2', 'VIEWER'));
    expect(api.grantAccountAccess).toHaveBeenCalledTimes(1);
  });

  it('shares with the whole family and revokes deselected viewers', async () => {
    api.grantAccountAccess.mockResolvedValue({});
    api.revokeAccountAccess.mockResolvedValue({});
    renderPage();
    await screen.findByRole('heading', { name: 'Courant' });
    fireEvent.click(within(card('Courant')).getByRole('button', { name: /partager/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('Toute la famille'));
    fireEvent.click(within(dialog).getByRole('button', { name: /enregistrer/i }));
    await waitFor(() => expect(api.grantAccountAccess).toHaveBeenCalledWith('a-shared', 'kid', 'VIEWER'));
    expect(api.revokeAccountAccess).not.toHaveBeenCalled();

    fireEvent.click(within(card('Courant')).getByRole('button', { name: /partager/i }));
    const again = await screen.findByRole('dialog');
    fireEvent.click(within(again).getByLabelText('Privé'));
    fireEvent.click(within(again).getByRole('button', { name: /enregistrer/i }));
    await waitFor(() => expect(api.revokeAccountAccess).toHaveBeenCalledWith('a-shared', 'u2'));
  });

  it('reloads accounts under the newly selected household', async () => {
    renderPage();
    await screen.findByText('Livret A');
    expect(api.getAccounts).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Changer de famille' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Coloc' }));
    await waitFor(() => expect(api.getAccounts).toHaveBeenCalledTimes(2));
    expect(api.setHouseholdId).toHaveBeenLastCalledWith('h2');
    expect(api.getHouseholdMembers).toHaveBeenLastCalledWith('h2');
  });

  it('treats a 409 on re-grant as success', async () => {
    api.grantAccountAccess.mockRejectedValue(Object.assign(new Error('User already has access to this account'), { status: 409 }));
    renderPage();
    await screen.findByText('Livret A');
    fireEvent.click(within(card('Livret A')).getByRole('button', { name: /partager/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('Membres choisis'));
    fireEvent.click(within(dialog).getByLabelText('Bob'));
    fireEvent.click(within(dialog).getByRole('button', { name: /enregistrer/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('reloads access after a partial failure and keeps the dialog open with the error', async () => {
    api.grantAccountAccess.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('boom'));
    renderPage();
    await screen.findByText('Livret A');
    const before = api.getAccounts.mock.calls.length;
    fireEvent.click(within(card('Livret A')).getByRole('button', { name: /partager/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('Toute la famille'));
    fireEvent.click(within(dialog).getByRole('button', { name: /enregistrer/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('boom');
    await waitFor(() => expect(api.getAccounts.mock.calls.length).toBeGreaterThan(before));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
