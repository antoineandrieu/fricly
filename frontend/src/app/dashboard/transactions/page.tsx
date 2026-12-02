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
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'EUR',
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
          <h1 className="text-2xl font-bold text-gray-900">Transactions</h1>
          <p className="text-gray-500">{total} total transactions</p>
        </div>
        {importableAccounts.length > 0 && (
          <button
            onClick={() => setImporting(true)}
            className="flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-white hover:bg-primary-700"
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
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search transactions..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>{cat.name}</option>
          ))}
        </select>
      </div>

      {/* Transaction List */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {tx.date ? format(new Date(tx.date), 'MMM d, yyyy') : '-'}
                  </td>
                  <td className="px-6 py-4">
                    <div>
                      <p className="font-medium text-gray-900">{tx.merchantName || tx.description || 'Unknown'}</p>
                      {tx.description && tx.description !== tx.merchantName && (
                        <p className="text-sm text-gray-500">{tx.description}</p>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <select
                      value={tx.categoryId || ''}
                      onChange={(e) => handleCategoryChange(tx.id, e.target.value)}
                      className="text-sm border border-gray-300 rounded-md px-2 py-1 focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className={`px-6 py-4 text-right font-medium ${
                    tx.amount >= 0 ? 'text-green-600' : 'text-gray-900'
                  }`}>
                    {formatCurrency(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {transactions.length === 0 && (
          <div className="p-12 text-center text-gray-500">
            No transactions found. Sync your accounts to import transactions.
          </div>
        )}
      </div>

      {/* Pagination */}
      {total > 20 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Showing {page * 20 + 1} to {Math.min((page + 1) * 20, total)} of {total}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-4 py-2 text-sm border border-gray-300 rounded-lg disabled:opacity-50"
            >
              Previous
            </button>
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={(page + 1) * 20 >= total}
              className="px-4 py-2 text-sm border border-gray-300 rounded-lg disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}