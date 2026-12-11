import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RegisterPage from './page';

describe('RegisterPage (signups paused)', () => {
  it('shows the pause notice and a demo CTA, without a form', () => {
    render(<RegisterPage />);
    expect(screen.getByText('Les inscriptions ne sont pas encore ouvertes. En attendant, vous pouvez essayer Fricly sans compte.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /essayer la démo/i }).getAttribute('href')).toBe('/demo');
    expect(screen.queryByRole('button', { name: /créer mon compte/i })).toBeNull();
    expect(screen.queryByLabelText(/mot de passe/i)).toBeNull();
  });
});
