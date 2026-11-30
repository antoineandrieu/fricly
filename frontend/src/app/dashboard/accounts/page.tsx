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
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(amount);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Accounts</h1>
          <p className="text-gray-500">Your connected bank accounts</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors">
          <Plus className="w-4 h-4" />
          Add Account
        </button>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border border-dashed border-gray-300 text-center">
          <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No accounts yet</h3>
          <p className="text-gray-500 mb-4">Connect a bank account to start tracking your finances</p>
          <button className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700">
            Connect Bank
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {accounts.map((account) => (
            <div key={account.id} data-testid="account-card" className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-primary-50 rounded-lg">
                  <Wallet className="w-6 h-6 text-primary-600" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-gray-900">{account.name}</h3>
                  <p className="text-sm text-gray-500">{account.displayName || account.type}</p>
                </div>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">{visibilityOf(account, members)}</span>
              </div>

              <div className="mb-4">
                <p className="text-3xl font-bold text-gray-900">
                  {formatCurrency(account.balance, account.currency)}
                </p>
                {account.iban && (
                  <p className="text-sm text-gray-500 font-mono mt-1">{account.iban}</p>
                )}
              </div>

              <button
                onClick={() => handleSync(account.id)}
                disabled={syncing === account.id}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncing === account.id ? 'animate-spin' : ''}`} />
                {syncing === account.id ? 'Syncing...' : 'Sync Transactions'}
              </button>
              {account.myRole === 'OWNER' && (
                <button
                  onClick={() => setSharingId(account.id)}
                  className="mt-2 w-full flex items-center justify-center gap-2 px-4 py-2 text-primary-700 hover:bg-primary-50 rounded-lg transition-colors"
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

      <div className="bg-blue-50 p-4 rounded-lg">
        <h3 className="font-medium text-blue-900 mb-2">Demo Mode</h3>
        <p className="text-sm text-blue-700">
          Click "Sync Transactions" on any account to load sample transaction data.
        </p>
      </div>
    </div>
  );
}