'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Transaction, Category, Account } from '@/types';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Upload } from 'lucide-react';
import { ImportDialog } from './import-dialog';
import { alertClass, fieldClass, PageHeader, PageLoading, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filterCategory, setFilterCategory] = useState('');
  const [importing, setImporting] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [categoryError, setCategoryError] = useState('');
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
      setLoadError('');
    } catch {
      setLoadError('Impossible de charger les opérations.');
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryChange = async (txId: string, categoryId: string) => {
    try {
      await api.updateTransactionCategory(txId, categoryId || null);
      setCategoryError('');
      loadData();
    } catch {
      setCategoryError('Le classement n’a pas été enregistré. Réessayez.');
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
    }).format(amount);
  };

  if (loading) return <PageLoading label="Opérations" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opérations"
        description={loadError ? 'Chargement impossible' : total === 0 ? 'Aucune opération' : `${total} opération${total > 1 ? 's' : ''}`}
        action={importableAccounts.length > 0 ? (
          <button type="button" onClick={() => setImporting(true)} className={primaryButtonClass}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Importer un CSV
          </button>
        ) : undefined}
      />

      {importing && (
        <ImportDialog
          accounts={importableAccounts}
          onImported={loadData}
          onClose={() => setImporting(false)}
        />
      )}

      {loadError && (
        <div role="alert" className={alertClass}>
          <p>{loadError}</p>
          <button type="button" onClick={() => loadData()} className={`${secondaryButtonClass} mt-3`}>Réessayer</button>
        </div>
      )}
      {categoryError && <p role="alert" className={alertClass}>{categoryError}</p>}

      {/* Filters */}
      <div className="max-w-xs">
        <label htmlFor="transaction-category" className="mb-1 block text-sm font-semibold">Catégorie</label>
        <select
          id="transaction-category"
          value={filterCategory}
          onChange={(e) => { setPage(0); setFilterCategory(e.target.value); }}
          className={fieldClass}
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
                    {tx.date ? format(new Date(tx.date), 'd MMM yyyy', { locale: fr }) : 'Date inconnue'}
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
                      aria-label={`Catégorie de ${tx.merchantName || tx.description || 'la transaction'}`}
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
                  <td className="px-6 py-4 text-right font-semibold tabular-nums">
                    {formatCurrency(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loadError && transactions.length === 0 && (
          <div className="p-12 text-center text-fricly-ink">
            <p className="font-semibold">Aucune opération pour l’instant.</p>
            {importableAccounts.length > 0 ? (
              <p className="mt-2 text-fricly-ink/70">Utilisez « Importer un CSV » : c’est le relevé que votre banque vous laisse télécharger.</p>
            ) : accounts.length === 0 ? (
              <p className="mt-2 text-fricly-ink/70">
                Ajoutez d’abord un compte.{' '}
                <Link href="/dashboard/accounts" className="font-semibold text-fricly-ink underline underline-offset-4">Ajouter un compte</Link>
              </p>
            ) : (
              <p className="mt-2 text-fricly-ink/70">Une personne autorisée sur le compte peut importer le relevé de la banque.</p>
            )}
          </div>
        )}
      </div>

      {/* Pagination */}
      {total > 20 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-fricly-ink/70">
            {page * 20 + 1}–{Math.min((page + 1) * 20, total)} sur {total}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className={secondaryButtonClass}
            >
              Précédent
            </button>
            <button
              type="button"
              onClick={() => setPage(p => p + 1)}
              disabled={(page + 1) * 20 >= total}
              className={secondaryButtonClass}
            >
              Suivant
            </button>
          </div>
        </div>
      )}
    </div>
  );
}