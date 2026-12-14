import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HouseholdProvider, useHousehold } from './household-context';
import { HouseholdSelector } from '@/components/household-selector';

const { api } = vi.hoisted(() => ({
  api: { getHouseholds: vi.fn(), setHouseholdId: vi.fn(), setHouseholdNotFoundHandler: vi.fn() },
}));
vi.mock('@/lib/api', () => ({ api }));

const households = [
  { id: 'h1', name: 'Famille Martin' },
  { id: 'h2', name: 'Coloc' },
];

function Probe() {
  const { activeHouseholdId, loading } = useHousehold();
  return <p data-testid="active">{loading ? 'loading' : activeHouseholdId ?? 'none'}</p>;
}

describe('HouseholdProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    api.getHouseholds.mockResolvedValue(households);
  });

  it('ignores a stored id missing from fresh households and never sends it as a header', async () => {
    localStorage.setItem('activeHouseholdId', 'stale-id');
    render(<HouseholdProvider><Probe /></HouseholdProvider>);

    await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('h1'));
    expect(api.setHouseholdId).not.toHaveBeenCalledWith('stale-id');
    expect(api.setHouseholdId).toHaveBeenCalledWith('h1');
    expect(localStorage.getItem('activeHouseholdId')).toBe('h1');
  });

  it('keeps a stored id that is still valid', async () => {
    localStorage.setItem('activeHouseholdId', 'h2');
    render(<HouseholdProvider><Probe /></HouseholdProvider>);

    await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('h2'));
    expect(api.setHouseholdId).toHaveBeenCalledWith('h2');
  });

  it('switches household through the selector, setting the header id before exposing it, and persists only the id', async () => {
    render(<HouseholdProvider><HouseholdSelector /><Probe /></HouseholdProvider>);
    await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('h1'));

    fireEvent.click(screen.getByRole('button', { name: 'Changer de famille' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Coloc' }));

    await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('h2'));
    expect(api.setHouseholdId).toHaveBeenLastCalledWith('h2');
    expect(localStorage.getItem('activeHouseholdId')).toBe('h2');
    expect(Object.keys(localStorage)).toEqual(['activeHouseholdId']);
  });

  it('refuses to select an id that is not one of the user households', async () => {
    let ctx: ReturnType<typeof useHousehold> | undefined;
    function Grab() { ctx = useHousehold(); return null; }
    render(<HouseholdProvider><Grab /><Probe /></HouseholdProvider>);
    await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('h1'));

    act(() => ctx!.setActiveHouseholdId('intruder'));

    expect(screen.getByTestId('active')).toHaveTextContent('h1');
    expect(api.setHouseholdId).not.toHaveBeenCalledWith('intruder');
  });

  it('selects a preferred id that was just fetched, overriding the stored one', async () => {
    localStorage.setItem('activeHouseholdId', 'h1');
    let ctx: ReturnType<typeof useHousehold> | undefined;
    function Grab() { ctx = useHousehold(); return null; }
    render(<HouseholdProvider><Grab /><Probe /></HouseholdProvider>);
    await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('h1'));
    api.getHouseholds.mockResolvedValue([...households, { id: 'h-new', name: 'Nouvelle' }]);

    await act(async () => { await ctx!.refreshHouseholds('h-new'); });

    expect(screen.getByTestId('active')).toHaveTextContent('h-new');
    expect(api.setHouseholdId).toHaveBeenLastCalledWith('h-new');
    expect(localStorage.getItem('activeHouseholdId')).toBe('h-new');
  });

  it('keeps the stored id and exposes an error when households cannot be fetched', async () => {
    localStorage.setItem('activeHouseholdId', 'h2');
    api.getHouseholds.mockRejectedValue(new Error('Failed to fetch'));
    function ErrProbe() { const { error, activeHouseholdId } = useHousehold(); return <p data-testid="err">{error ?? 'ok'}|{activeHouseholdId ?? 'none'}</p>; }
    render(<HouseholdProvider><ErrProbe /></HouseholdProvider>);
    await waitFor(() => expect(screen.getByTestId('err')).toHaveTextContent('Failed to fetch'));
    expect(localStorage.getItem('activeHouseholdId')).toBe('h2');
  });

  it('refreshes households and drops a stale selection when the API reports household 404', async () => {
    render(<HouseholdProvider><Probe /></HouseholdProvider>);
    await waitFor(() => expect(screen.getByTestId('active')).toHaveTextContent('h1'));
    const handler = api.setHouseholdNotFoundHandler.mock.calls.at(-1)![0];
    api.getHouseholds.mockResolvedValue([{ id: 'h2', name: 'Coloc' }]);

    await act(async () => { await handler(); });

    expect(screen.getByTestId('active')).toHaveTextContent('h2');
  });
});
