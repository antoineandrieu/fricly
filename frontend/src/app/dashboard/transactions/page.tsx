'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Transaction, Category, Account } from '@/types';
import { format } from 'date-fns';
import { Loader2, Search, Filter, ChevronDown, Upload } from 'lucide-react';
import { ImportDialog } from './import-dialog';

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filterCategory, setFilterCategory] = useState('');
  const [importing, setImporting] = useState(false);
  // UX only: the backend remains the authority on who may import into an account.
  const importableAccounts = accounts.filter((account) => account.myRole === 'OWNER');

  useEffect(() => {
    loadData();
  }, [page, filterCategory]);

  const loadData = async () => {
    try {
      const [txData, catData, accData] = await Promise.all([
        api.getTransactions({ limit: 20, offset: page * 20, categoryId: filterCategory || undefined }),
        api.getCategories(),
        api.getAccounts(),
      ]);
      setTransactions(txData.transactions);
      setTotal(txData.total);
      setCategories(catData);
      setAccounts(accData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryChange = async (txId: string, categoryId: string) => {
    try {
      await api.updateTransactionCategory(txId, categoryId || null);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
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
          <h1 className="text-2xl font-bold text-fricly-ink">Transactions</h1>
          <p className="text-fricly-ink/70">{total} total transactions</p>
        </div>
        {importableAccounts.length > 0 && (
          <button
            onClick={() => setImporting(true)}
            className="flex items-center gap-2 rounded-xl bg-fricly-ink px-4 py-2 text-white hover:bg-fricly-ink/90"
          >
            <Upload className="h-4 w-4" />
            Importer un CSV
          </button>
        )}
      </div>

      {importing && (
        <ImportDialog
          accounts={importableAccounts}
          onImported={loadData}
          onClose={() => setImporting(false)}
        />
      )}

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fricly-ink/60" />
          <input
            type="text"
            placeholder="Rechercher une transaction…"
            className="w-full pl-10 pr-4 py-2 border border-fricly-ink/30 rounded-xl focus:ring-2 focus:ring-fricly-ink focus:border-transparent"
          />
        </div>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-4 py-2 border border-fricly-ink/30 rounded-xl focus:ring-2 focus:ring-fricly-ink focus:border-transparent"
        >
          <option value="">Toutes les catégories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>{cat.name}</option>
          ))}
        </select>
      </div>

      {/* Transaction List */}
      <div className="bg-white rounded-3xl shadow-sm border border-fricly-ink/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-fricly-lilac/40 border-b border-fricly-ink/15">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-fricly-ink/70 uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-fricly-ink/70 uppercase">Description</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-fricly-ink/70 uppercase">Catégorie</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-fricly-ink/70 uppercase">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fricly-ink/10">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-fricly-lilac/40">
                  <td className="px-6 py-4 text-sm text-fricly-ink/70">
                    {tx.date ? format(new Date(tx.date), 'MMM d, yyyy') : '-'}
                  </td>
                  <td className="px-6 py-4">
                    <div>
                      <p className="font-medium text-fricly-ink">{tx.merchantName || tx.description || 'Sans libellé'}</p>
                      {tx.description && tx.description !== tx.merchantName && (
                        <p className="text-sm text-fricly-ink/70">{tx.description}</p>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <select
                      value={tx.categoryId || ''}
                      onChange={(e) => handleCategoryChange(tx.id, e.target.value)}
                      className="text-sm border border-fricly-ink/30 rounded-md px-2 py-1 focus:ring-2 focus:ring-fricly-ink"
                    >
                      <option value="">Non classée</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                      ))}
                    </select>
                    {!tx.categoryId && tx.suggestedCategory && (
                      <button
                        type="button"
                        onClick={() => handleCategoryChange(tx.id, tx.suggestedCategory!.id)}
                        className="mt-1 block text-left text-xs text-fricly-ink/70 underline"
                      >
                        Suggestion : {tx.suggestedCategory.icon} {tx.suggestedCategory.name}
                      </button>
                    )}
                  </td>
                  <td className={`px-6 py-4 text-right font-medium ${
                    tx.amount >= 0 ? 'text-green-600' : 'text-fricly-ink'
                  }`}>
                    {formatCurrency(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {transactions.length === 0 && (
          <div className="p-12 text-center text-fricly-ink/70">
            Aucune transaction trouvée. Synchronisez vos comptes pour importer des transactions.
          </div>
        )}
      </div>

      {/* Pagination */}
      {total > 20 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-fricly-ink/70">
            Showing {page * 20 + 1} to {Math.min((page + 1) * 20, total)} of {total}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-4 py-2 text-sm border border-fricly-ink/30 rounded-xl disabled:opacity-50"
            >
              Précédent
            </button>
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={(page + 1) * 20 >= total}
              className="px-4 py-2 text-sm border border-fricly-ink/30 rounded-xl disabled:opacity-50"
            >
              Suivant
            </button>
          </div>
        </div>
      )}
    </div>
  );
}