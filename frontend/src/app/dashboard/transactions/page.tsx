'use client';

import Image from 'next/image';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useApi } from '@/contexts/dashboard-context';
import { Transaction, Category, Account } from '@/types';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Upload } from 'lucide-react';
import { ImportDialog } from './import-dialog';
import { useDashboardHref } from '@/contexts/dashboard-context';
import { TransactionsList } from '@/components/transactions-list';
import { alertClass, fieldClass, PageHeader, PageLoading, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';
import { CategoryMark } from '@/components/ui/brand';

export default function TransactionsPage() {
  const api = useApi();
  const dashboardHref = useDashboardHref();
  const demo = api.mode === 'demo';
  const [sampleBusy, setSampleBusy] = useState(false);
  const [sampleMessage, setSampleMessage] = useState('');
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
  const [pendingRowIds, setPendingRowIds] = useState<string[]>([]);
  const pendingCategories = useRef(new Set<string>());
  const requestId = useRef(0);
  const filterRef = useRef<HTMLSelectElement>(null);
  const latestLoad = useRef<() => Promise<void>>(async () => {});
  // UX only: the backend remains the authority on who may import into an account.
  const importableAccounts = accounts.filter((account) => account.myRole === 'OWNER');

  useEffect(() => {
    latestLoad.current = loadData;
    void loadData();
    return () => {
      ++requestId.current;
      latestLoad.current = async () => {};
    };
  }, [page, filterCategory]);

  const loadData = async () => {
    const current = ++requestId.current;
    try {
      const [txData, catData, accData] = await Promise.all([
        api.getTransactions({ limit: 20, offset: page * 20, categoryId: filterCategory || undefined }),
        api.getCategories(),
        api.getAccounts(),
      ]);
      if (current !== requestId.current) return;
      const focusedRow = document.activeElement?.closest<HTMLElement>('[data-transaction-id]');
      if (focusedRow && !txData.transactions.some((tx: Transaction) => tx.id === focusedRow.dataset.transactionId)) {
        filterRef.current?.focus({ preventScroll: true });
      }
      setTransactions((previous) => txData.transactions.map((tx: Transaction) => {
        if (pendingCategories.current.has(tx.id)) return previous.find((old) => old.id === tx.id) ?? tx;
        return tx;
      }));
      setTotal(txData.total);
      setCategories(catData);
      setAccounts(accData);
      setLoadError('');
    } catch {
      if (current !== requestId.current) return;
      setLoadError('Impossible de charger les opérations.');
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  };

  const handleCategoryChange = async (txId: string, categoryId: string) => {
    if (pendingCategories.current.has(txId)) return;
    const original = transactions.find((tx) => tx.id === txId);
    if (!original) return;
    pendingCategories.current.add(txId);
    setPendingRowIds((previous) => [...previous, txId]);
    setCategoryError('');
    setTransactions((previous) => previous.map((tx) => tx.id === txId ? { ...tx, categoryId: categoryId || null } : tx));
    try {
      await api.updateTransactionCategory(txId, categoryId || null);
      pendingCategories.current.delete(txId);
      setPendingRowIds((previous) => previous.filter((id) => id !== txId));
      void latestLoad.current();
    } catch {
      pendingCategories.current.delete(txId);
      setPendingRowIds((previous) => previous.filter((id) => id !== txId));
      setTransactions((previous) => previous.map((tx) => tx.id === txId ? { ...tx, categoryId: original.categoryId } : tx));
      setCategoryError('Le classement n’a pas été enregistré. Réessayez.');
    }
  };

  const importSample = async () => {
    const demoApi = api as unknown as { importDemoExample?: () => Promise<{ imported: number }> };
    if (!demoApi.importDemoExample) return;
    setSampleBusy(true);
    setSampleMessage('');
    try {
      const result = await demoApi.importDemoExample();
      setSampleMessage(result.imported > 0 ? `${result.imported} opérations d’exemple importées.` : 'L’exemple est déjà importé.');
      await loadData();
    } catch (err) {
      setSampleMessage(err instanceof Error ? err.message : 'Import impossible.');
    } finally {
      setSampleBusy(false);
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
        action={importableAccounts.length > 0 ? (demo ? (
          <button type="button" onClick={importSample} disabled={sampleBusy} className={primaryButtonClass}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Importer l’exemple Fricly
          </button>
        ) : (
          <button type="button" onClick={() => setImporting(true)} className={primaryButtonClass}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Importer un CSV
          </button>
        )) : undefined}
      />

      {sampleMessage && <p role="status" className="text-sm text-fricly-ink/70">{sampleMessage}</p>}

      {importing && !demo && (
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
      <p role="status" className={pendingRowIds.length ? 'text-sm text-fricly-ink/70' : 'sr-only'}>{pendingRowIds.length ? 'Enregistrement de la catégorie…' : ''}</p>

      {/* Filters */}
      <div className="max-w-xs">
        <label htmlFor="transaction-category" className="mb-1 block text-sm font-semibold">Catégorie</label>
        <div className="relative">
          {filterCategory && <CategoryMark category={categories.find((category) => category.id === filterCategory)} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2" />}
          <select
            id="transaction-category"
            ref={filterRef}
            value={filterCategory}
            onChange={(e) => { setPage(0); setFilterCategory(e.target.value); }}
            className={`${fieldClass} ${filterCategory ? 'pl-10' : ''}`}
          >
            <option value="">Toutes les catégories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Transaction List — responsive: card list on mobile, table on desktop */}
      {transactions.length === 0 ? (
        <div className="rounded-3xl border border-fricly-ink/10 bg-white p-12 text-center shadow-sm">
          <Image src="/brand/mascot/sommeil.png" alt="" width={144} height={96} className="mx-auto mb-4" />
          <p className="font-semibold text-fricly-ink">Aucune opération pour l’instant.</p>
          {importableAccounts.length > 0 ? (
            <p className="mt-2 text-fricly-ink/70">Utilisez « Importer un CSV » : c’est le relevé que votre banque vous laisse télécharger.</p>
          ) : accounts.length === 0 ? (
            <p className="mt-2 text-fricly-ink/70">
              Ajoutez d’abord un compte.{' '}
              <Link href={dashboardHref('/accounts')} className="font-semibold text-fricly-ink underline underline-offset-4">Ajouter un compte</Link>
            </p>
          ) : (
            <p className="mt-2 text-fricly-ink/70">Une personne autorisée sur le compte peut importer le relevé de la banque.</p>
          )}
        </div>
      ) : (
        <TransactionsList
          transactions={transactions}
          categories={categories}
          onCategoryChange={handleCategoryChange}
          pendingIds={pendingRowIds}
          formatCurrency={formatCurrency}
        />
      )}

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
