import { describe, expect, it } from 'vitest';
import { readableAuthError } from './auth-error';

describe('readableAuthError', () => {
  const fallback = 'Fricly ne répond pas. Réessayez dans un moment.';

  it('translates known English auth failures', () => {
    expect(readableAuthError(new Error('Invalid credentials'), fallback)).toBe('E-mail ou mot de passe incorrect.');
    expect(readableAuthError(new Error('Email already registered'), fallback)).toBe('Un compte existe déjà avec cet e-mail.');
  });

  it('hides a dead server behind the fallback', () => {
    expect(readableAuthError(new TypeError('Failed to fetch'), fallback)).toBe(fallback);
    expect(readableAuthError(new Error('Request failed'), fallback)).toBe(fallback);
  });

  it('keeps a message the server already wrote for a person', () => {
    expect(readableAuthError(new Error('E-mail ou mot de passe incorrect.'), fallback)).toBe('E-mail ou mot de passe incorrect.');
  });
});