'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useHousehold } from '@/contexts/household-context';
import { Account, HouseholdMember } from '@/types';
import { Wallet, RefreshCw, Plus, Loader2, Building2, Share2 } from 'lucide-react';
import { ShareDialog } from './share-dialog';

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
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [sharingId, setSharingId] = useState<string | null>(null);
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
    } catch (err) {
      console.error(err);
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

  const handleSync = async (accountId: string) => {
    const connection = connections.find((item) => item.status === 'active' && item.accounts?.some((account: Account) => account.id === accountId));
    if (!connection) return;
    setSyncing(connection.id);
    try {
      await api.syncConnection(connection.id);
      await loadAccounts();
    } catch (err) {
      console.error(err);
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-fricly-ink" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fricly-ink">Comptes</h1>
          <p className="text-fricly-ink/70">Vos comptes bancaires connectés</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-fricly-ink text-white rounded-xl hover:bg-fricly-ink/90 transition-colors">
          <Plus className="w-4 h-4" />
          Ajouter un compte
        </button>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-dashed border-fricly-ink/30 text-center">
          <Building2 className="w-12 h-12 text-fricly-ink/60 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-fricly-ink mb-2">Aucun compte pour le moment</h3>
          <p className="text-fricly-ink/70 mb-4">Connectez un compte bancaire pour suivre vos finances</p>
          <button className="px-4 py-2 bg-fricly-ink text-white rounded-xl hover:bg-fricly-ink/90">
            Connecter une banque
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
                  <p className="text-sm text-fricly-ink/70">{account.displayName || account.type}</p>
                </div>
                <span className="rounded-full bg-fricly-lilac px-2 py-0.5 text-xs font-medium text-fricly-ink">{visibilityOf(account, members)}</span>
              </div>

              <div className="mb-4">
                <p className="text-3xl font-bold text-fricly-ink">
                  {formatCurrency(account.balance, account.currency)}
                </p>
                {account.iban && (
                  <p className="text-sm text-fricly-ink/70 font-mono mt-1">{account.iban}</p>
                )}
              </div>

              <button
                onClick={() => handleSync(account.id)}
                disabled={syncing === account.id}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-fricly-ink/80 hover:bg-fricly-lilac rounded-xl transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncing === account.id ? 'animate-spin' : ''}`} />
                {syncing === account.id ? 'Synchronisation…' : 'Synchroniser'}
              </button>
              {account.myRole === 'OWNER' && (
                <button
                  onClick={() => setSharingId(account.id)}
                  className="mt-2 w-full flex items-center justify-center gap-2 px-4 py-2 text-fricly-ink hover:bg-fricly-lilac rounded-xl transition-colors"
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

      <div className="bg-fricly-lilac p-4 rounded-xl">
        <h3 className="font-medium text-fricly-ink mb-2">Mode démo</h3>
        <p className="text-sm text-fricly-ink">
          Cliquez sur « Synchroniser » sur un compte pour charger des transactions d’exemple.
        </p>
      </div>
    </div>
  );
}