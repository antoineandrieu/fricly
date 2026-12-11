import { ApiClient, ApiError } from './api';
import type { CsvImportResult } from '@/types';

export type DemoNotice = 'expired' | 'lost';

/**
 * Request-scoped transport for the public demo. Same screens, different client: it only ever
 * calls the same-origin proxy, has no token or household storage, and opens (or validates) its
 * server-side session before any read. One instance per mounted demo layout, so tabs never share
 * state and the signed-in app's `api` singleton is untouched.
 */
export class DemoApiClient extends ApiClient {
  override readonly mode = 'demo' as const;
  private session: Promise<void> | null = null;
  private listeners = new Set<(notice: DemoNotice) => void>();

  constructor(baseUrl = '/api/demo') {
    super(baseUrl);
  }

  override getToken(): string | null { return null; }
  override setToken(_token: string): void { /* the demo never stores a token */ }
  override clearToken(): void { /* nothing stored */ }
  /** The gateway derives the household from the cookie; the client never names one. */
  override setHouseholdId(_id: string | null): void { /* ignored */ }

  onNotice(listener: (notice: DemoNotice) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Opens or validates the session. Concurrent callers share one in-flight request. */
  ensureSession(force = false): Promise<void> {
    if (force || !this.session) {
      const attempt = this.openSession();
      this.session = attempt;
      attempt.catch(() => { if (this.session === attempt) this.session = null; });
    }
    return this.session;
  }

  private async openSession(): Promise<void> {
    const res = await fetch(`${this.baseUrl}/demo/session`, { method: 'POST', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!res.ok) throw new ApiError('La démo est momentanément indisponible.', res.status);
    const body = await res.json().catch(() => ({}));
    if (body.replacedExpiredSession) this.listeners.forEach((l) => l('expired'));
    else if (body.replacedLostSession) this.listeners.forEach((l) => l('lost'));
  }

  protected override async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    await this.ensureSession();
    try {
      return await super.request<T>(endpoint, { credentials: 'same-origin', ...options });
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) throw err;
      await this.ensureSession(true);
      return super.request<T>(endpoint, { credentials: 'same-origin', ...options });
    }
  }

  /** The session's own user, resolved server-side from the cookie. */
  override async me() {
    return this.request<{ id: string; name: string }>('/demo/me');
  }

  /** Restores this workspace's seed data. The server keeps the session and its expiry. */
  async resetDemo() {
    await this.request<void>('/demo/reset', { method: 'POST', body: JSON.stringify({ confirm: true }) });
  }

  /** Demo equivalent of the CSV import: the fixed sample file bundled with the demo backend. */
  async importDemoExample() {
    return this.request<CsvImportResult>('/demo/import-example', { method: 'POST', body: '{}' });
  }
}
