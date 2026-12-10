'use client';

import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Category, Transaction } from '@/types';
import { CategoryIcon } from '@/components/ui/brand';
import categoryAssets from '../../public/brand/categories/manifest.json';

const categoryIconsById = new Map(categoryAssets.icons.map(({ id }) => [id, id]));
const categoryIconsByLabel = new Map(categoryAssets.icons.flatMap(({ id, labels }) =>
  [labels.fr, labels.en].map((label) => [label.toLowerCase(), id] as const),
));

function CategoryMark({ category }: { category: Pick<Category, 'id' | 'icon' | 'name'> & { isDefault?: boolean } }) {
  const asset = categoryIconsById.get(category.id)
    ?? (category.isDefault ? categoryIconsByLabel.get(category.name.trim().toLowerCase()) : undefined);

  if (!asset) return <span aria-hidden="true">{category.icon} </span>;

  return <CategoryIcon asset={asset} />;
}

interface Props {
  transactions: Transaction[];
  categories: Category[];
  onCategoryChange: (txId: string, categoryId: string) => void;
  formatCurrency: (amount: number) => string;
}

export function TransactionsList({ transactions, categories, onCategoryChange, formatCurrency }: Props) {
  if (transactions.length === 0) return null;

  return (
    <>
      {/* Mobile: card list */}
      <ul className="space-y-2 md:hidden" aria-label="Opérations">
        {transactions.map((tx) => {
          const cat = categories.find((c) => c.id === tx.categoryId);
          const suggested = !tx.categoryId ? tx.suggestedCategory : null;
          return (
            <li key={tx.id} className="rounded-2xl border border-fricly-ink/10 bg-white p-4">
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
                <select
                  aria-label={`Catégorie de ${tx.merchantName || tx.description || 'la transaction'}`}
                  value={tx.categoryId || ''}
                  onChange={(e) => onCategoryChange(tx.id, e.target.value)}
                  className="min-h-11 flex-1 rounded-xl border border-fricly-ink/20 bg-white px-3 py-2 text-sm focus:border-fricly-ink focus:outline-none focus:ring-2 focus:ring-fricly-ink/30"
                >
                  <option value="">Non classée</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                  ))}
                </select>
                {suggested && (
                  <button
                    type="button"
                    onClick={() => onCategoryChange(tx.id, suggested.id)}
                    className="min-h-11 rounded-xl border border-fricly-ink/20 bg-fricly-lilac px-3 text-sm font-semibold text-fricly-ink hover:bg-fricly-lilac/70"
                  >
                    <CategoryMark category={suggested} />{suggested.name}
                  </button>
                )}
                {cat && !suggested && (
                  <span className="inline-flex min-h-11 items-center rounded-xl bg-fricly-lilac px-3 text-sm font-semibold text-fricly-ink">
                    <CategoryMark category={cat} />{cat.name}
                  </span>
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
                    {categories.filter((category) => category.id === tx.categoryId).map((category) => (
                      <CategoryMark key={category.id} category={category} />
                    ))}
                    <select
                      aria-label={`Catégorie de ${tx.merchantName || tx.description || 'la transaction'}`}
                      value={tx.categoryId || ''}
                      onChange={(e) => onCategoryChange(tx.id, e.target.value)}
                      className="rounded-md border border-fricly-ink/30 px-2 py-1 text-sm focus:ring-2 focus:ring-fricly-ink"
                    >
                      <option value="">Non classée</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                      ))}
                    </select>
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
