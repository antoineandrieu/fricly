const KNOWN: Record<string, string> = {
  'Invalid credentials': 'E-mail ou mot de passe incorrect.',
  'Email already registered': 'Un compte existe déjà avec cet e-mail.',
};

export function readableAuthError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : '';
  if (message in KNOWN) return KNOWN[message];
  if (!message || message === 'Failed to fetch' || message === 'Request failed' || /NetworkError|Load failed/i.test(message)) {
    return fallback;
  }
  return message;
}
