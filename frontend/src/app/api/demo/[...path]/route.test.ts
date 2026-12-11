import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const ctx = (path: string[]) => ({ params: { path } });
let upstream: Array<{ url: string; init: RequestInit }>;

beforeEach(() => {
  upstream = [];
  vi.stubEnv('DEMO_BACKEND_URL', 'http://demo-proxy:8080');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    upstream.push({ url, init });
    return new Response('{"ok":true}', {
      status: 201,
      headers: { 'content-type': 'application/json', 'set-cookie': 'fricly_demo=abc; Path=/; HttpOnly; SameSite=Lax', 'x-powered-by': 'express', 'access-control-allow-origin': '*' },
    });
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const req = (method: string, path: string, headers: Record<string, string> = {}, body?: string) =>
  new Request(`http://localhost:3000/api/demo/${path}`, { method, headers, body });

describe('/api/demo proxy', () => {
  it('is closed when no upstream is configured', async () => {
    vi.stubEnv('DEMO_BACKEND_URL', '');
    const res = await POST(req('POST', 'demo/session'), ctx(['demo', 'session']));
    expect(res.status).toBe(503);
    expect(upstream).toHaveLength(0);
  });

  it('forwards to the fixed upstream, keeping only the demo cookie and stripping caller identity', async () => {
    const res = await GET(req('GET', 'accounts?limit=5', {
      authorization: 'Bearer prod', 'x-household-id': 'prod-h', 'x-forwarded-for': '6.6.6.6', 'x-real-ip': '6.6.6.6', host: 'evil.test',
      cookie: 'session=prod; fricly_demo=tok123; other=1',
    }), ctx(['accounts']));
    expect(res.status).toBe(201);
    expect(upstream).toHaveLength(1);
    expect(upstream[0].url).toBe('http://demo-proxy:8080/accounts?limit=5');
    const h = new Headers(upstream[0].init.headers as any);
    expect(h.get('cookie')).toBe('fricly_demo=tok123');
    for (const name of ['authorization', 'x-household-id', 'x-forwarded-for', 'x-real-ip', 'host']) expect(h.get(name)).toBeNull();
    expect(upstream[0].init.redirect).toBe('manual');
  });

  it('never lets the caller pick the upstream host', async () => {
    for (const path of [['..', 'auth', 'login'], ['auth', 'login'], ['http://evil.test/x'], ['accounts', '..', 'auth']]) {
      const res = await GET(req('GET', path.join('/')), ctx(path));
      expect(res.status).toBe(404);
    }
    expect(upstream).toHaveLength(0);
  });

  it('refuses methods and paths outside the allowlist, including arbitrary CSV', async () => {
    expect((await POST(req('POST', 'transactions/import/preview'), ctx(['transactions', 'import', 'preview']))).status).toBe(404);
    expect((await POST(req('POST', 'auth/login'), ctx(['auth', 'login']))).status).toBe(404);
    expect((await GET(req('GET', 'demo/reset'), ctx(['demo', 'reset']))).status).toBe(404);
    expect(upstream).toHaveLength(0);
  });

  it('returns no-store, relays the demo cookie and drops other upstream headers', async () => {
    const res = await POST(req('POST', 'demo/session'), ctx(['demo', 'session']));
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toContain('fricly_demo=abc');
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(await res.json()).toEqual({ ok: true });
  });

  it('rejects oversize bodies before contacting the backend', async () => {
    const res = await POST(req('POST', 'demo/reset', { 'content-type': 'application/json' }, 'x'.repeat(300 * 1024)), ctx(['demo', 'reset']));
    expect(res.status).toBe(413);
    expect(upstream).toHaveLength(0);
  });

  it('turns upstream failures into a plain 502 without leaking the upstream address', async () => {
    (fetch as any).mockRejectedValueOnce(new Error('connect ECONNREFUSED 10.0.0.5:8080'));
    const res = await GET(req('GET', 'accounts'), ctx(['accounts']));
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('10.0.0.5');
  });
});
