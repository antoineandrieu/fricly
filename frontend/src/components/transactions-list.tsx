'use client';

import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Category, Transaction } from '@/types';
import { CategoryMark } from '@/components/ui/brand';

interface Props {
  transactions: Transaction[];
  categories: Category[];
  onCategoryChange: (txId: string, categoryId: string) => void;
  pendingIds?: string[];
  formatCurrency: (amount: number) => string;
}

export function TransactionsList({ transactions, categories, onCategoryChange, formatCurrency, pendingIds = [] }: Props) {
  if (transactions.length === 0) return null;

  return (
    <>
      {/* Mobile: card list */}
      <ul className="space-y-2 md:hidden" aria-label="Opérations">
        {transactions.map((tx) => {
          const cat = categories.find((c) => c.id === tx.categoryId);
          const suggested = !tx.categoryId ? tx.suggestedCategory : null;
          return (
            <li key={tx.id} data-transaction-id={tx.id} className="rounded-2xl border border-fricly-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-fricly-ink truncate">{tx.merchantName || tx.description || 'Sans libellé'}</p>
                  {tx.description && tx.description !== tx.merchantName && (
                    <p className="mt-0.5 truncate text-sm text-fricly-ink/70">{tx.description}</p>
                  )}
                  <p className="mt-1 text-xs text-fricly-ink/70">
                    {tx.date ? format(new Date(tx.date), 'd MMM yyyy', { locale: fr }) : 'Date inconnue'}
                  </p>
                </div>
                <p className="shrink-0 text-right font-semibold tabular-nums text-fricly-ink">
                  {formatCurrency(tx.amount)}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-48 flex-1">
                  <CategoryMark key={tx.categoryId ?? 'unclassified'} category={cat} className={`${pendingIds.includes(tx.id) ? 'motion-enter ' : ''}pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2`} />
                  <select
                    aria-label={`Catégorie de ${tx.merchantName || tx.description || 'la transaction'}`}
                    value={tx.categoryId || ''}
                    aria-busy={pendingIds.includes(tx.id)}
                    onChange={(e) => onCategoryChange(tx.id, e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-fricly-ink/20 bg-white py-2 pl-10 pr-3 text-sm focus:border-fricly-ink focus:outline-none focus:ring-2 focus:ring-fricly-ink/30"
                  >
                    <option value="">Non classée</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                    ))}
                  </select>
                </div>
                {suggested && (
                  <button
                    type="button"
                    onClick={() => onCategoryChange(tx.id, suggested.id)}
                    className="min-h-11 rounded-xl border border-fricly-ink/20 bg-fricly-lilac px-3 text-sm font-semibold text-fricly-ink hover:bg-fricly-lilac/70"
                  >
                    <CategoryMark category={suggested} className="mr-1" />{suggested.name}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Desktop: table */}
      <div className="hidden overflow-hidden rounded-3xl border border-fricly-ink/10 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-fricly-ink/15 bg-fricly-lilac/40">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase text-fricly-ink/70">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase text-fricly-ink/70">Description</th>
                <th className="px-6 py-3 text-left text-xs font-medium uppercase text-fricly-ink/70">Catégorie</th>
                <th className="px-6 py-3 text-right text-xs font-medium uppercase text-fricly-ink/70">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fricly-ink/10">
              {transactions.map((tx) => (
                <tr key={tx.id} data-transaction-id={tx.id} className="hover:bg-fricly-lilac/40">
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
                    <div className="flex items-center gap-2">
                      <CategoryMark key={tx.categoryId ?? 'unclassified'} category={categories.find((category) => category.id === tx.categoryId)} className={pendingIds.includes(tx.id) ? 'motion-enter' : undefined} />
                      <select
                        aria-label={`Catégorie de ${tx.merchantName || tx.description || 'la transaction'}`}
                        value={tx.categoryId || ''}
                        aria-busy={pendingIds.includes(tx.id)}
                        onChange={(e) => onCategoryChange(tx.id, e.target.value)}
                        className="rounded-md border border-fricly-ink/30 px-2 py-1 text-sm focus:ring-2 focus:ring-fricly-ink"
                      >
                        <option value="">Non classée</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                        ))}
                      </select>
                    </div>
                    {!tx.categoryId && tx.suggestedCategory && (
                      <button
                        type="button"
                        onClick={() => onCategoryChange(tx.id, tx.suggestedCategory!.id)}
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
      </div>
    </>
  );
}
