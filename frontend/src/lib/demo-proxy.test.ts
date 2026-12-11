import { describe, expect, it } from 'vitest';
import { isDemoRequestAllowed, upstreamPath } from './demo-proxy';

describe('demo proxy allowlist', () => {
  const ok = (m: string, p: string) => expect(isDemoRequestAllowed(m, p)).toBe(true);
  const no = (m: string, p: string) => expect(isDemoRequestAllowed(m, p)).toBe(false);

  it('allows the dashboard reads and the demo endpoints', () => {
    for (const p of ['accounts', 'transactions', 'budgets', 'savings', 'forecast', 'recurring', 'scenarios', 'assets', 'insights/dashboard', 'categories', 'tags', 'households', 'households/h1/members', 'connections']) ok('GET', p);
    ok('GET', 'demo/me'); ok('POST', 'demo/session'); ok('POST', 'demo/reset'); ok('POST', 'demo/import-example');
    ok('PUT', 'savings'); ok('POST', 'connections'); ok('POST', 'connections/c1/sync');
    ok('POST', 'households/h1/invites'); ok('DELETE', 'households/h1/invites/i1');
  });

  it('refuses real auth, token invitations, arbitrary CSV and shared-data writes', () => {
    no('POST', 'auth/login'); no('GET', 'auth/me'); no('POST', 'invites/abc/accept');
    no('POST', 'transactions/import/preview'); no('POST', 'transactions/import/confirm');
    no('POST', 'categories'); no('POST', 'households'); no('POST', 'households/h1/members');
    no('GET', 'demo/reset'); no('DELETE', 'demo/session'); no('PUT', 'demo/import-example');
    no('TRACE', 'accounts'); no('CONNECT', 'accounts');
  });

  it('refuses traversal and malformed paths', () => {
    for (const p of ['../auth/login', 'accounts/../auth/login', 'accounts/%2e%2e/auth/login', 'accounts/..%2fauth', 'accounts\\..\\auth', '', '/accounts', 'accounts//x', 'accounts/%00', 'transactions/import%2fpreview', 'unknown']) no('POST', p);
    for (const p of ['../auth/me', 'accounts/%2E%2E/auth/me']) no('GET', p);
  });

  it('builds the upstream path from re-encoded segments only', () => {
    expect(upstreamPath(['households', 'h 1', 'members'])).toBe('households/h%201/members');
    expect(upstreamPath(['demo', 'session'])).toBe('demo/session');
  });
});
