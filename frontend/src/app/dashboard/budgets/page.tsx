'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Budget, Category } from '@/types';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { Plus, Loader2, Pencil, Trash2 } from 'lucide-react';

export default function BudgetsPage() {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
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
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce budget ?')) return;
    try {
      await api.deleteBudget(id);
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
          <h1 className="text-2xl font-bold text-fricly-ink">Budgets</h1>
          <p className="text-fricly-ink/70">Gérez vos limites de dépenses</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2 bg-fricly-ink text-white rounded-xl hover:bg-fricly-ink/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Ajouter un budget
        </button>
      </div>

      {/* Ajouter un budget Form */}
      {showForm && (
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-fricly-ink/10">
          <h2 className="text-lg font-semibold mb-4">Créer un budget</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-fricly-ink mb-2">Catégorie</label>
                <select
                  value={formData.categoryId}
                  onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                  className="w-full px-4 py-2 border border-fricly-ink/30 rounded-xl focus:ring-2 focus:ring-fricly-ink"
                  required
                >
                  <option value="">Choisir une catégorie</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-fricly-ink mb-2">Montant</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  className="w-full px-4 py-2 border border-fricly-ink/30 rounded-xl focus:ring-2 focus:ring-fricly-ink"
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
                  className="w-full px-4 py-2 border border-fricly-ink/30 rounded-xl focus:ring-2 focus:ring-fricly-ink"
                >
                  <option value="WEEKLY">Hebdomadaire</option>
                  <option value="MONTHLY">Mensuel</option>
                  <option value="YEARLY">Annuel</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-fricly-ink mb-2">Date de début</label>
                <input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  className="w-full px-4 py-2 border border-fricly-ink/30 rounded-xl focus:ring-2 focus:ring-fricly-ink"
                  required
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 bg-fricly-ink text-white rounded-xl hover:bg-fricly-ink/90"
              >
                Créer le budget
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 border border-fricly-ink/30 rounded-xl hover:bg-fricly-lilac/40"
              >
                Annuler
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Budget List */}
      {budgets.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-dashed border-fricly-ink/30 text-center">
          <h3 className="text-lg font-medium text-fricly-ink mb-2">Aucun budget pour le moment</h3>
          <p className="text-fricly-ink/70 mb-4">Créez des budgets pour suivre vos dépenses</p>
          <button
            onClick={() => setShowForm(true)}
            className="px-4 py-2 bg-fricly-ink text-white rounded-xl hover:bg-fricly-ink/90"
          >
            Créer mon premier budget
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {budgets.map((budget) => (
            <div key={budget.id} className="bg-white p-6 rounded-3xl shadow-sm border border-fricly-ink/10">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{budget.category.icon}</span>
                  <div>
                    <h3 className="font-semibold text-fricly-ink">{budget.category.name}</h3>
                    <p className="text-sm text-fricly-ink/70">{budget.period.toLowerCase()}</p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => handleDelete(budget.id)}
                    className="p-2 text-fricly-ink/60 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mb-4">
                <p className="text-3xl font-bold text-fricly-ink">{formatCurrency(budget.amount)}</p>
              </div>

              <div className="text-sm text-fricly-ink/70">
                <p>Started {format(new Date(budget.startDate), 'MMM d, yyyy')}</p>
                {budget.endDate && (
                  <p>Ends {format(new Date(budget.endDate), 'MMM d, yyyy')}</p>
                )}
              </div>

              <div className={`mt-4 px-3 py-1 rounded-full text-xs font-medium inline-block ${
                budget.isActive ? 'bg-green-100 text-green-700' : 'bg-fricly-lilac text-fricly-ink/80'
              }`}>
                {budget.isActive ? 'Actif' : 'Inactif'}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}