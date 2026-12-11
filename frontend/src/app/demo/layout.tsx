'use client';

import { Fragment, ReactNode, useCallback, useEffect, useState } from 'react';
import { AuthContext, type AuthContextType } from '@/hooks/useAuth';
import type { User } from '@/types';
import { ApiProvider, DashboardBaseProvider } from '@/contexts/dashboard-context';
import { DashboardShell } from '@/components/dashboard-shell';
import { DemoApiClient, type DemoNotice } from '@/lib/demo-api';
import { primaryButtonClass } from '@/components/ui/chrome';
import { DemoBanner } from './demo-banner';

const NOTICES: Record<DemoNotice, string> = {
  expired: 'Votre démo précédente a expiré : un nouvel espace fictif vient d’être créé.',
  lost: 'Votre espace précédent n’est plus disponible : un nouvel espace fictif vient d’être créé.',
};

/**
 * Persistent across every /demo screen. Owns one DemoApiClient (one session request per tab)
 * and opens the server-side session before any screen reads data.
 */
export default function DemoLayout({ children }: { children: ReactNode }) {
  const [client] = useState(() => new DemoApiClient());
  const [state, setState] = useState<'opening' | 'ready' | 'error'>('opening');
  const [notice, setNotice] = useState<DemoNotice | null>(null);
  const [user, setUser] = useState<User | null>(null);
  // Bumping it remounts the screens, which drops everything they fetched (scoped to this layout).
  const [revision, setRevision] = useState(0);
  const refetch = useCallback(() => setRevision((n) => n + 1), []);

  const open = useCallback((force = false) => {
    setState('opening');
    client.ensureSession(force)
      .then(() => client.me())
      .then((me) => { setUser({ id: me.id, name: me.name } as User); setState('ready'); }, () => setState('error'));
  }, [client]);

  useEffect(() => {
    const off = client.onNotice((n) => { setNotice(n); refetch(); });
    open();
    return off;
  }, [client, open, refetch]);

  // A tab left in the background may show a workspace another tab reset, or one that expired.
  // Revalidate and drop its screen state on every activation: even a short absence can be stale.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      client.ensureSession(true).then(refetch, () => undefined);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [client, refetch]);

  // The demo has no sign-in: the identity is the server session's own user, scoped to this layout.
  const auth: AuthContextType = {
    user,
    loading: state === 'opening',
    login: async () => { throw new Error('Connexion indisponible dans la démo.'); },
    register: async () => { throw new Error('Inscription indisponible dans la démo.'); },
    logout: () => undefined,
  };

  return (
    <AuthContext.Provider value={auth}>
    <ApiProvider client={client}>
      <DashboardBaseProvider base="/demo">
        {state === 'ready' ? (
          <DashboardShell
            userName="Démo"
            banner={<DemoBanner onReset={refetch} />}
            notice={notice && <p role="status" className="mb-4 rounded-2xl bg-fricly-apricot/40 p-3 text-sm font-semibold">{NOTICES[notice]}</p>}
          >
            <Fragment key={revision}>{children}</Fragment>
          </DashboardShell>
        ) : (
          <div className="grid min-h-screen place-items-center bg-fricly-canvas p-6 text-fricly-ink">
            {state === 'opening' ? (
              <p role="status">Ouverture de la démo…</p>
            ) : (
              <div role="alert" className="space-y-3 text-center">
                <p>La démo est momentanément indisponible.</p>
                <button type="button" onClick={() => open(true)} className={primaryButtonClass}>Réessayer</button>
              </div>
            )}
          </div>
        )}
      </DashboardBaseProvider>
    </ApiProvider>
    </AuthContext.Provider>
  );
}
