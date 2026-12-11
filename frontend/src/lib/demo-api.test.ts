import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { DemoApiClient } from './demo-api';

type Call = { url: string; init: RequestInit };
let calls: Call[];
let handler: (url: string, init: RequestInit) => Response;

beforeEach(() => {
  calls = [];
  handler = () => new Response('{}', { status: 200 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return handler(url, init);
  }));
  localStorage.clear();
});
afterEach(() => { vi.unstubAllGlobals(); });

const session = (extra: object = {}) => new Response(JSON.stringify({ expiresAt: '2026-12-12T10:00:00.000Z', replacedExpiredSession: false, replacedLostSession: false, ...extra }), { status: 201 });

describe('DemoApiClient', () => {
  it('talks only to the same-origin demo proxy and never sends production credentials', async () => {
    localStorage.setItem('token', 'prod-token');
    localStorage.setItem('activeHouseholdId', 'prod-household');
    handler = (url) => (url.endsWith('/demo/session') ? session() : new Response('[]', { status: 200 }));
    const client = new DemoApiClient();
    client.setHouseholdId('prod-household');
    await client.getAccounts();
    expect(calls.map((c) => c.url)).toEqual(['/api/demo/demo/session', '/api/demo/accounts']);
    for (const { init } of calls) {
      const headers = (init.headers ?? {}) as Record<string, string>;
      expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('authorization');
      expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('x-household-id');
    }
    expect(client.getToken()).toBeNull();
    client.setToken('x');
    expect(localStorage.getItem('token')).toBe('prod-token');
    expect(localStorage.getItem('activeHouseholdId')).toBe('prod-household');
  });

  it('shares one in-flight session request among concurrent reads and validates before the first read', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    handler = (url) => (url.endsWith('/demo/session') ? session() : new Response('[]', { status: 200 }));
    (fetch as any).mockImplementation(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      if (url.endsWith('/demo/session')) await gate;
      return handler(url, init);
    });
    const client = new DemoApiClient();
    const reads = Promise.all([client.getAccounts(), client.getBudgets(), client.getHouseholds()]);
    await Promise.resolve();
    expect(calls.map((c) => c.url)).toEqual(['/api/demo/demo/session']);
    release();
    await reads;
    expect(calls.filter((c) => c.url.endsWith('/demo/session'))).toHaveLength(1);
    expect(calls.findIndex((c) => c.url.endsWith('/accounts'))).toBeGreaterThan(0);
  });

  it('retries once after the cookie expires, then reports the expiry', async () => {
    let first = true;
    let reads = 0;
    handler = (url) => {
      if (url.endsWith('/demo/session')) return session(first ? {} : { replacedExpiredSession: true });
      reads += 1;
      if (reads === 1) return new Response('{"message":"Session démo absente ou expirée."}', { status: 401 });
      return new Response('[]', { status: 200 });
    };
    const client = new DemoApiClient();
    const notices: string[] = [];
    client.onNotice((n) => notices.push(n));
    await client.ensureSession();
    first = false;
    await expect(client.getAccounts()).resolves.toEqual([]);
    expect(reads).toBe(2);
    expect(notices).toEqual(['expired']);
  });

  it('gives up after one retry', async () => {
    handler = (url) => (url.endsWith('/demo/session') ? session() : new Response('{"message":"no"}', { status: 401 }));
    const client = new DemoApiClient();
    await expect(client.getAccounts()).rejects.toBeInstanceOf(ApiError);
    expect(calls.filter((c) => c.url.endsWith('/accounts'))).toHaveLength(2);
  });

  it('reports a lost workspace distinctly', async () => {
    handler = () => session({ replacedLostSession: true });
    const client = new DemoApiClient();
    const notices: string[] = [];
    client.onNotice((n) => notices.push(n));
    await client.ensureSession();
    expect(notices).toEqual(['lost']);
  });

  it('exposes the sample import and simulated services as demo equivalents', async () => {
    handler = (url) => (url.endsWith('/demo/session') ? session() : new Response('{"imported":8,"skippedDuplicates":0,"errors":[]}', { status: 201 }));
    const client = new DemoApiClient();
    await expect(client.importDemoExample()).resolves.toMatchObject({ imported: 8 });
    expect(calls.at(-1)).toMatchObject({ url: '/api/demo/demo/import-example' });
    expect((calls.at(-1)!.init as RequestInit).method).toBe('POST');
    expect(client.mode).toBe('demo');
  });
});
