'use client';

import { ChangeEvent, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Transaction, Category, Account } from '@/types';
import { format } from 'date-fns';
import { Loader2, Search, Upload } from 'lucide-react';

type ImportPreviewRow = {
  rowNumber: number;
  date: string;
  description: string;
  amount: number;
  externalId: string;
  isDuplicate: boolean;
};

type ImportPreview = {
  accountId: string;
  rows: ImportPreviewRow[];
  summary: {
    parsed: number;
    importable: number;
    duplicates: number;
    errors: number;
  };
  errors: { rowNumber: number; message: string }[];
};

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filterCategory, setFilterCategory] = useState('');
  const [importAccountId, setImportAccountId] = useState('');
  const [csvContent, setCsvContent] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const [importError, setImportError] = useState('');

  useEffect(() => {
    loadData();
  }, [page, filterCategory]);

  useEffect(() => {
    if (!importAccountId && accounts.length > 0) {
      setImportAccountId(accounts[0].id);
    }
  }, [accounts, importAccountId]);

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

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setPreview(null);
    setImportMessage('');
    setImportError('');

    if (!file) return;

    setCsvFileName(file.name);
    setCsvContent(await file.text());
  };

  const previewImport = async () => {
    if (!importAccountId || !csvContent) return;

    setImporting(true);
    setImportError('');
    setImportMessage('');
    try {
      const result = await api.previewCsvImport({ accountId: importAccountId, csvContent });
      setPreview(result);
    } catch (error: any) {
      setImportError(error.message || 'CSV preview failed');
    } finally {
      setImporting(false);
    }
  };

  const commitImport = async () => {
    if (!importAccountId || !csvContent || preview?.accountId !== importAccountId) return;

    setImporting(true);
    setImportError('');
    setImportMessage('');
    try {
      const result = await api.commitCsvImport({ accountId: importAccountId, csvContent });
      setImportMessage(
        `Import complete: ${result.summary.imported} imported, ${result.summary.ignored} ignored, ${result.summary.errors} errors.`,
      );
      setPreview(null);
      setCsvContent('');
      setCsvFileName('');
      setPage(0);
      await loadData();
    } catch (error: any) {
      setImportError(error.message || 'CSV import failed');
    } finally {
      setImporting(false);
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
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Upload className="w-5 h-5 text-primary-600" />
          <div>
            <h2 className="font-semibold text-gray-900">Import CSV</h2>
            <p className="text-sm text-gray-500">Upload a bank CSV, preview rows, then confirm import.</p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto_auto] md:items-end">
          <label className="block">
            <span className="block text-sm font-medium text-gray-700 mb-1">Target account</span>
            <select
              value={importAccountId}
              onChange={(event) => {
                setImportAccountId(event.target.value);
                setPreview(null);
                setImportMessage('');
                setImportError('');
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.displayName || account.name} ({account.currency})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-sm font-medium text-gray-700 mb-1">CSV file</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="block w-full text-sm text-gray-700 file:mr-4 file:rounded-lg file:border-0 file:bg-primary-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-primary-700 hover:file:bg-primary-100"
            />
          </label>

          <button
            type="button"
            onClick={previewImport}
            disabled={!csvContent || !importAccountId || importing}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg disabled:opacity-50"
          >
            {importing ? 'Working...' : 'Preview'}
          </button>

          <button
            type="button"
            onClick={commitImport}
            disabled={!preview || preview.accountId !== importAccountId || preview.summary.importable === 0 || importing}
            className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
          >
            Import
          </button>
        </div>

        {csvFileName && <p className="text-sm text-gray-500">Selected: {csvFileName}</p>}
        {importError && <p className="text-sm text-red-600">{importError}</p>}
        {importMessage && <p className="text-sm text-green-600">{importMessage}</p>}

        {preview && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Parsed</p><p className="font-semibold">{preview.summary.parsed}</p></div>
              <div className="rounded-lg bg-green-50 p-3"><p className="text-xs text-gray-500">Importable</p><p className="font-semibold">{preview.summary.importable}</p></div>
              <div className="rounded-lg bg-yellow-50 p-3"><p className="text-xs text-gray-500">Duplicates</p><p className="font-semibold">{preview.summary.duplicates}</p></div>
              <div className="rounded-lg bg-red-50 p-3"><p className="text-xs text-gray-500">Errors</p><p className="font-semibold">{preview.summary.errors}</p></div>
            </div>

            <div className="max-h-72 overflow-auto border border-gray-100 rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left">Row</th>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-left">Description</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {preview.rows.slice(0, 20).map((row) => (
                    <tr key={row.externalId}>
                      <td className="px-3 py-2">{row.rowNumber}</td>
                      <td className="px-3 py-2">{format(new Date(row.date), 'MMM d, yyyy')}</td>
                      <td className="px-3 py-2">{row.description}</td>
                      <td className="px-3 py-2 text-right">{formatCurrency(row.amount)}</td>
                      <td className="px-3 py-2">{row.isDuplicate ? 'Duplicate' : 'Ready'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview.errors.length > 0 && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                <p className="font-medium">Rows with errors</p>
                <ul className="list-disc pl-5">
                  {preview.errors.slice(0, 5).map((error) => (
                    <li key={`${error.rowNumber}-${error.message}`}>Row {error.rowNumber}: {error.message}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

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
            No transactions found. Import a CSV or sync your accounts to add transactions.
          </div>
        )}
      </div>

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
