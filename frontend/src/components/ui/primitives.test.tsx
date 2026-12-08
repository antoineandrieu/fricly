import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DataState } from './data-state';
import { PeriodPicker } from './period-picker';
import { WalletMascot } from './wallet-mascot';

describe('DataState', () => {
  it('distinguishes loading, error, unavailable and empty from a real zero', () => {
    const { rerender } = render(<DataState status="loading" label="Solde">x</DataState>);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement');
    rerender(<DataState status="error" label="Solde" onRetry={() => {}}>x</DataState>);
    expect(screen.getByRole('alert')).toHaveTextContent('Solde');
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
    rerender(<DataState status="unavailable" label="Solde">x</DataState>);
    expect(screen.getByText('Pas disponible pour le moment.')).toBeInTheDocument();
    rerender(<DataState status="empty" label="Solde">x</DataState>);
    expect(screen.getByText('Rien pour le moment.')).toBeInTheDocument();
    rerender(<DataState status="ready" label="Solde"><span>0,00 €</span></DataState>);
    expect(screen.getByText('0,00 €')).toBeInTheDocument();
  });

  it('calls onRetry', () => {
    const onRetry = vi.fn();
    render(<DataState status="error" label="Flux" onRetry={onRetry}>x</DataState>);
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('PeriodPicker', () => {
  it('shows the French month and moves by one month', () => {
    const onChange = vi.fn();
    render(<PeriodPicker value="2026-01" max="2026-12" onChange={onChange} />);
    expect(screen.getByText(/janvier 2026/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(onChange).toHaveBeenLastCalledWith('2025-12');
    fireEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-02');
  });

  it('disables next at the max month', () => {
    render(<PeriodPicker value="2026-12" max="2026-12" onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeDisabled();
  });
});

describe('WalletMascot', () => {
  it('is decorative', () => {
    const { container } = render(<WalletMascot />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
