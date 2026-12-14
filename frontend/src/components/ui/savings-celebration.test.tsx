import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SavingsCelebration } from './savings-celebration';

describe('SavingsCelebration', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(cleanup);

  it('announces a new achievement once, then stays silent on reopening', () => {
    const first = render(<SavingsCelebration achievementId="a1" goalName="Voyage" />);
    expect(screen.getByRole('status')).toHaveTextContent('Objectif atteint : Voyage');
    first.unmount();
    render(<SavingsCelebration achievementId="a1" goalName="Voyage" />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('stays silent without a confirmed achievement', () => {
    render(<SavingsCelebration achievementId={null} goalName="Voyage" />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
