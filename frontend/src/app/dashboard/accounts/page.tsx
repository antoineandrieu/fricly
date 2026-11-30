'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Account } from '@/types';
import { Wallet, RefreshCw, Plus, Loader2, Building2 } from 'lucide-react';

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState<string | null>(null);

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    try {
      const [accountData, connectionData] = await Promise.all([api.getAccounts(), api.getConnections()]);
      setAccounts(accountData);
      setConnections(connectionData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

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
            <div key={account.id} className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-primary-50 rounded-lg">
                  <Wallet className="w-6 h-6 text-primary-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">{account.name}</h3>
                  <p className="text-sm text-gray-500">{account.displayName || account.type}</p>
                </div>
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
            </div>
          ))}
        </div>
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