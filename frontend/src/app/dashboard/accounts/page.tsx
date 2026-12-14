'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi, useDashboardHref } from '@/contexts/dashboard-context';
import { useHousehold } from '@/contexts/household-context';
import { Account, HouseholdMember } from '@/types';
import { Wallet, RefreshCw, Plus, Loader2, Building2, Share2 } from 'lucide-react';
import { ShareDialog } from './share-dialog';
import { alertClass, PageHeader, PageLoading, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';

const ACCOUNT_LABELS: Record<Account['type'], string> = {
  CURRENT: 'Courant',
  SAVINGS: 'Épargne',
  CREDIT: 'Crédit',
  INVESTMENT: 'Investissement',
  OTHER: 'Autre',
};

type Visibility = 'Privé' | 'Partagé' | 'Joint' | 'Compte enfant';

function visibilityOf(account: Account, members: HouseholdMember[]): Visibility {
  const access = account.access ?? [];
  const owners = access.filter((entry) => entry.role === 'OWNER');
  const childIds = new Set(members.filter((member) => member.role === 'CHILD').map((member) => member.userId));
  if (owners.some((entry) => childIds.has(entry.userId))) return 'Compte enfant';
  if (owners.length > 1) return 'Joint';
  if (access.some((entry) => entry.role === 'VIEWER')) return 'Partagé';
  return 'Privé';
}

export default function AccountsPage() {
  const api = useApi();
  const dashboardHref = useDashboardHref();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');
  const [connectNotice, setConnectNotice] = useState('');
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [accountsError, setAccountsError] = useState('');
  const sharing = accounts.find((account) => account.id === sharingId) ?? null;
  const { activeHouseholdId } = useHousehold();
  const activeRef = useRef(activeHouseholdId);
  activeRef.current = activeHouseholdId;

  const loadAccounts = useCallback(async () => {
    const householdId = activeRef.current;
    if (!householdId) return;
    try {
      const [accountData, connectionData, memberData] = await Promise.all([
        api.getAccounts(),
        api.getConnections(),
        api.getHouseholdMembers(householdId).catch(() => [] as HouseholdMember[]),
      ]);
      if (activeRef.current !== householdId) return;
      setAccounts(accountData);
      setConnections(connectionData);
      setMembers(memberData);
      setAccountsError('');
    } catch {
      setAccountsError('Impossible de charger les comptes.');
    } finally {
      if (activeRef.current === householdId) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeHouseholdId) return;
    setLoading(true);
    setSharingId(null);
    loadAccounts();
  }, [activeHouseholdId, loadAccounts]);

  useEffect(() => {
    if (!activeHouseholdId) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!code || !state) return;
    const key = `fricly-bank-callback:${code}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    setConnecting(true);
    setConnectError('');
    setConnectNotice('');
    api.completeConnection(code, state)
      .then(async (result) => {
        window.history.replaceState({}, '', dashboardHref('/accounts'));
        await loadAccounts();
        if ((result.accountsCreated ?? 0) === 0 && (result.accountsSkipped ?? 0) > 0) {
          setConnectNotice('Ce compte est déjà connecté.');
        }
      })
      .catch(() => {
        sessionStorage.removeItem(key);
        setConnectError('La connexion à la banque a échoué. Réessayez.');
      })
      .finally(() => setConnecting(false));
  }, [activeHouseholdId, loadAccounts, api, dashboardHref]);

  const handleConnect = async () => {
    setConnecting(true);
    setConnectError('');
    try {
      const started = await api.startConnection();
      if (started.authorizationUrl) {
        window.location.assign(started.authorizationUrl);
        return;
      }
      await loadAccounts();
    } catch {
      setConnectError('La connexion à la banque a échoué. Réessayez.');
    } finally {
      setConnecting(false);
    }
  };

  const handleSync = async (accountId: string) => {
    const connection = connections.find((item) => item.status === 'active' && item.accounts?.some((account: Account) => account.id === accountId));
    if (!connection || syncing) return;
    setConnectError('');
    setConnectNotice('');
    setSyncing(connection.id);
    try {
      await api.syncConnection(connection.id);
      await loadAccounts();
      setConnectNotice('Synchronisation terminée.');
    } catch {
      setConnectError('La synchronisation a échoué. Réessayez.');
    } finally {
      setSyncing(null);
    }
  };

  const formatCurrency = (amount: number, currency: string = 'EUR') => {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency,
    }).format(amount);
  };

  if (loading) return <PageLoading label="Comptes" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comptes"
        description="Les comptes bancaires de la maison"
        action={(
          <button type="button" onClick={handleConnect} disabled={connecting} className={primaryButtonClass}>
            {connecting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            Ajouter un compte
          </button>
        )}
      />
      {connectError && <p role="alert" className={alertClass}>{connectError}</p>}
      {connectNotice && <p role="status" className="text-sm text-fricly-ink/70">{connectNotice}</p>}
      {syncing && <p role="status" className="text-sm text-fricly-ink/70">Synchronisation en cours…</p>}
      {api.mode === 'demo' && <p role="note" className="text-sm text-fricly-ink/70">Connexion bancaire simulée : aucune banque réelle n’est contactée.</p>}

      {accountsError && accounts.length === 0 ? (
        <div role="alert" className={alertClass}>
          <p>{accountsError}</p>
          <button type="button" onClick={() => void loadAccounts()} className={`${secondaryButtonClass} mt-3`}>Réessayer</button>
        </div>
      ) : accounts.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-dashed border-fricly-ink/30 text-center">
          <Building2 className="w-12 h-12 text-fricly-ink/60 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-fricly-ink mb-2">Aucun compte pour le moment</h3>
          <p className="text-fricly-ink/70 mb-4">Ajoutez un compte pour voir où part l’argent de la maison.</p>
          <button type="button" onClick={handleConnect} disabled={connecting} className={primaryButtonClass}>
            Ajouter un compte
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {accounts.map((account) => (
            <div key={account.id} data-testid="account-card" className="bg-white p-6 rounded-3xl shadow-sm border border-fricly-ink/10">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-fricly-lilac rounded-xl">
                  <Wallet className="w-6 h-6 text-fricly-ink" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-fricly-ink">{account.name}</h3>
                  <p className="text-sm text-fricly-ink/70">{account.displayName || ACCOUNT_LABELS[account.type]}</p>
                </div>
                <span className="rounded-full bg-fricly-lilac px-2 py-0.5 text-xs font-medium text-fricly-ink">{visibilityOf(account, members)}</span>
              </div>

              <div className="mb-4">
                <p className="text-3xl font-black tabular-nums tracking-tight">
                  {formatCurrency(account.balance, account.currency)}
                </p>
                {account.iban && (
                  <p className="text-sm text-fricly-ink/70 font-mono mt-1">{account.iban}</p>
                )}
              </div>

              <button
                onClick={() => handleSync(account.id)}
                disabled={Boolean(syncing)}
                className={`${secondaryButtonClass} w-full`}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Synchroniser
              </button>
              {account.myRole === 'OWNER' && (
                <button
                  onClick={() => setSharingId(account.id)}
                  className={`${secondaryButtonClass} mt-2 w-full`}
                >
                  <Share2 className="w-4 h-4" />
                  Partager
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {sharing && (
        <ShareDialog
          account={sharing}
          members={members}
          onClose={() => setSharingId(null)}
          onChanged={loadAccounts}
          onSaved={() => { setSharingId(null); loadAccounts(); }}
        />
      )}

    </div>
  );
}