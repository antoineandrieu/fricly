import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HouseholdSelector } from './household-selector';

const setActiveHouseholdId = vi.fn();
vi.mock('@/contexts/household-context', () => ({
  useHousehold: () => ({
    households: [{ id: 'h1', name: 'Maison Martin' }, { id: 'h2', name: 'Chez Mamie' }],
    activeHouseholdId: 'h1',
    setActiveHouseholdId,
  }),
}));
vi.mock('@/contexts/dashboard-context', () => ({ useDashboardBase: () => '/dashboard' }));

describe('HouseholdSelector', () => {
  it('switches households and exposes the real management destination from its keyboard menu', () => {
    render(<HouseholdSelector collapsed />);

    fireEvent.click(screen.getByRole('button', { name: 'Changer de famille' }));
    expect(screen.getByRole('menuitem', { name: 'Gérer les familles' })).toHaveAttribute('href', '/dashboard/family');
    const otherHousehold = screen.getByRole('menuitemradio', { name: 'Chez Mamie' });
    fireEvent.click(otherHousehold);
    expect(setActiveHouseholdId).toHaveBeenCalledWith('h2');
  });

  it('closes on Escape and returns focus to the trigger', () => {
    render(<HouseholdSelector />);
    const trigger = screen.getByRole('button', { name: 'Changer de famille' });
    fireEvent.click(trigger);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Familles' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});