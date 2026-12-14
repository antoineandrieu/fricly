'use client';

import { useEffect, useState } from 'react';
import { useApi } from '@/contexts/dashboard-context';
import { Budget, Category } from '@/types';
import { format, startOfMonth } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Plus, Trash2 } from 'lucide-react';
import { fieldClass, PageHeader, PageLoading, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';
import { CategoryMark } from '@/components/ui/brand';
import { ActionStatus, type ActionPhase } from '@/components/ui/action-status';

export default function BudgetsPage() {
  const api = useApi();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [action, setAction] = useState<{ phase: ActionPhase; message?: string }>({ phase: 'idle' });
  const [formData, setFormData] = useState({
    categoryId: '',
    amount: '',
    period: 'MONTHLY',
    startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
  });
  const [suggestion, setSuggestion] = useState<{ amount: number; label: string } | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!showForm || !formData.categoryId) {
      setSuggestion(null);
      return;
    }
    let cancelled = false;
    api.getBudgetSuggestion({
      categoryId: formData.categoryId,
      period: formData.period,
      startDate: formData.startDate,
    }).then((result) => {
      if (!cancelled) setSuggestion(result.amount > 0 ? result : null);
    }).catch(() => {
      if (!cancelled) setSuggestion(null);
    });
    return () => {
      cancelled = true;
    };
  }, [showForm, formData.categoryId, formData.period, formData.startDate]);

  const loadData = async () => {
    try {
      const [budgetData, catData] = await Promise.all([
        api.getBudgets(),
        api.getCategories(),
      ]);
      setBudgets(budgetData);
      setCategories(catData.filter(c => c.type === 'DEBIT'));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (action.phase === 'pending') return;
    setAction({ phase: 'pending', message: 'Enregistrement du budget…' });
    try {
      await api.createBudget({
        categoryId: formData.categoryId,
        amount: parseFloat(formData.amount),
        period: formData.period,
        startDate: formData.startDate,
      });
      setShowForm(false);
      setFormData({
        categoryId: '',
        amount: '',
        period: 'MONTHLY',
        startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
      });
      await loadData();
      setAction({ phase: 'success', message: 'Budget enregistré.' });
    } catch {
      setAction({ phase: 'error', message: 'Le budget n’a pas été enregistré. Réessayez.' });
    }
  };

  const handleDelete = async (id: string) => {
    if (action.phase === 'pending' || !confirm('Supprimer ce budget ?')) return;
    setAction({ phase: 'pending', message: 'Suppression du budget…' });
    try {
      await api.deleteBudget(id);
      await loadData();
      setAction({ phase: 'success', message: 'Budget supprimé.' });
    } catch {
      setAction({ phase: 'error', message: 'Le budget n’a pas été supprimé. Réessayez.' });
    }
  };

  const periodLabel = (period: string) => ({ WEEKLY: 'Chaque semaine', MONTHLY: 'Chaque mois', YEARLY: 'Chaque année' }[period] ?? period);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
    }).format(amount);
  };

  if (loading) return <PageLoading label="Budgets" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets"
        description="Limites de dépenses par catégorie"
        action={(
          <button type="button" onClick={() => setShowForm(!showForm)} className={primaryButtonClass}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Ajouter un budget
          </button>
        )}
      />

      <ActionStatus {...action} />
      {showForm && (
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-fricly-ink/10">
          <h2 className="text-lg font-semibold mb-4">Créer un budget</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-fricly-ink mb-2">Catégorie</label>
                <div className="relative">
                  {formData.categoryId && <CategoryMark category={categories.find((category) => category.id === formData.categoryId)} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2" />}
                  <select
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className={`${fieldClass} ${formData.categoryId ? 'pl-10' : ''}`}
                    required
                  >
                    <option value="">Choisir une catégorie</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-fricly-ink mb-2">Montant</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  className={fieldClass}
                  placeholder="500,00"
                  required
                />
                {suggestion && (
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, amount: suggestion.amount.toFixed(2) })}
                    className="mt-2 text-left text-xs text-fricly-ink/70 underline"
                  >
                    Suggestion : {formatCurrency(suggestion.amount)} · {suggestion.label.replace(/^Dépensé /, 'dépensé ')}
                  </button>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-fricly-ink mb-2">Période</label>
                <select
                  value={formData.period}
                  onChange={(e) => setFormData({ ...formData, period: e.target.value })}
                  className={fieldClass}
                >
                  <option value="WEEKLY">Chaque semaine</option>
                  <option value="MONTHLY">Chaque mois</option>
                  <option value="YEARLY">Chaque année</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-fricly-ink mb-2">Date de début</label>
                <input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  className={fieldClass}
                  required
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={action.phase === 'pending'} className={primaryButtonClass}>Créer le budget</button>
              <button type="button" disabled={action.phase === 'pending'} onClick={() => setShowForm(false)} className={secondaryButtonClass}>Annuler</button>
            </div>
          </form>
        </div>
      )}

      {/* Budget List */}
      {budgets.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-dashed border-fricly-ink/30 text-center">
          <h3 className="text-lg font-medium text-fricly-ink mb-2">Aucun budget pour le moment</h3>
          <p className="text-fricly-ink/70 mb-4">Créez des budgets pour suivre les dépenses.</p>
          <button type="button" onClick={() => setShowForm(true)} className={primaryButtonClass}>
            Créer mon premier budget
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {budgets.map((budget) => (
            <div key={budget.id} className="bg-white p-6 rounded-3xl shadow-sm border border-fricly-ink/10">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <CategoryMark category={budget.category} className="h-8 w-8" />
                  <div>
                    <h3 className="font-semibold text-fricly-ink">{budget.category.name}</h3>
                    <p className="text-sm text-fricly-ink/70">{periodLabel(budget.period)}</p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label={`Supprimer ${budget.category.name}`}
                    onClick={() => handleDelete(budget.id)}
                    className="grid min-h-11 min-w-11 place-items-center rounded-full text-fricly-ink/70 hover:bg-fricly-apricot/60"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mb-4">
                <p className="text-3xl font-black tabular-nums tracking-tight">{formatCurrency(budget.amount)}</p>
              </div>

              <div className="text-sm text-fricly-ink/70">
                <p>Depuis le {format(new Date(budget.startDate), 'd MMM yyyy', { locale: fr })}</p>
                {budget.endDate && (
                  <p>Jusqu’au {format(new Date(budget.endDate), 'd MMM yyyy', { locale: fr })}</p>
                )}
              </div>

              <p className={`mt-4 inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                budget.isActive ? 'bg-fricly-lime text-fricly-ink' : 'bg-fricly-lilac text-fricly-ink'
              }`}>
                {budget.isActive ? 'Actif' : 'Inactif'}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
