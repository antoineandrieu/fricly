'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Overview, SpendingInsight, BudgetStatus } from '@/types';
import { 
  Wallet, 
  TrendingUp, 
  TrendingDown, 
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Loader2
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';

const COLORS = ['#22c55e', '#a855f7', '#f97316', '#eab308', '#3b82f6', '#ec4899', '#ef4444', '#10b981'];

export default function DashboardPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [insights, setInsights] = useState<SpendingInsight[]>([]);
  const [budgetStatuses, setBudgetStatuses] = useState<BudgetStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      const [overviewData, insightsData] = await Promise.all([
        api.getOverview(),
        api.getInsights(),
      ]);
      setOverview(overviewData);
      setInsights(insightsData);
      
      // Calculate budget statuses
      if (overviewData?.budgetHealth) {
        const totalBudgeted = overviewData.budgetHealth.totalBudgeted;
        const totalSpent = overviewData.budgetHealth.totalSpent;
        if (totalBudgeted > 0) {
          setBudgetStatuses([{
            budgetId: 'overall',
            categoryId: 'all',
            categoryName: 'Overall Budget',
            budgetAmount: totalBudgeted,
            spent: totalSpent,
            remaining: totalBudgeted - totalSpent,
            percentage: (totalSpent / totalBudgeted) * 100,
            isOverBudget: totalSpent > totalBudgeted,
          }]);
        }
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 text-red-600 rounded-lg">
        Error: {error}
      </div>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'EUR',
    }).format(amount);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500">Your financial overview</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary-50 rounded-lg">
              <Wallet className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Net Worth</p>
              <p className="text-2xl font-bold text-gray-900">
                {overview ? formatCurrency(overview.netWorth) : '€0.00'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-green-50 rounded-lg">
              <ArrowUpRight className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Monthly Income</p>
              <p className="text-2xl font-bold text-gray-900">
                {overview ? formatCurrency(overview.monthlyIncome) : '€0.00'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-red-50 rounded-lg">
              <ArrowDownRight className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Monthly Expenses</p>
              <p className="text-2xl font-bold text-gray-900">
                {overview ? formatCurrency(overview.monthlyExpenses) : '€0.00'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Budget Health */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Budget Health</h2>
          <div className={`
            px-3 py-1 rounded-full text-sm font-medium
            ${(overview?.budgetHealth?.healthScore ?? 0) >= 80 ? 'bg-green-100 text-green-700' :
              (overview?.budgetHealth?.healthScore ?? 0) >= 50 ? 'bg-yellow-100 text-yellow-700' :
              'bg-red-100 text-red-700'}
          `}>
            {overview?.budgetHealth?.healthScore || 0}% Healthy
          </div>
        </div>

        {budgetStatuses.length > 0 && (
          <div className="space-y-3">
            {budgetStatuses.map((status) => (
              <div key={status.budgetId}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium text-gray-700">{status.categoryName}</span>
                  <span className="text-gray-500">
                    {formatCurrency(status.spent)} / {formatCurrency(status.budgetAmount)}
                  </span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all ${
                      status.isOverBudget ? 'bg-red-500' :
                      status.percentage > 80 ? 'bg-yellow-500' : 'bg-green-500'
                    }`}
                    style={{ width: `${Math.min(status.percentage, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {overview?.budgetHealth.alerts && overview.budgetHealth.alerts.length > 0 && (
          <div className="mt-4 p-3 bg-yellow-50 rounded-lg">
            <div className="flex items-center gap-2 text-yellow-800">
              <AlertTriangle className="w-4 h-4" />
              <span className="text-sm font-medium">{overview.budgetHealth.alerts[0]}</span>
            </div>
          </div>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Spending Trends */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Spending Trends</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview?.trends || []}>
                <defs>
                  <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'white', 
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px'
                  }}
                />
                <Area 
                  type="monotone" 
                  dataKey="income" 
                  stroke="#22c55e" 
                  fill="url(#incomeGradient)"
                  name="Income"
                />
                <Area 
                  type="monotone" 
                  dataKey="expenses" 
                  stroke="#ef4444" 
                  fill="url(#expenseGradient)"
                  name="Expenses"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Spending by Category</h2>
          <div className="h-64 flex items-center">
            {overview?.categoryBreakdown && overview.categoryBreakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overview.categoryBreakdown}
                    dataKey="amount"
                    nameKey="categoryName"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {overview.categoryBreakdown.map((entry, index) => (
                      <Cell key={entry.categoryId} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'white', 
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px'
                    }}
                    formatter={(value: number) => formatCurrency(value)}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center text-gray-500 w-full">
                No spending data yet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Insights */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Insights</h2>
        <div className="space-y-3">
          {insights.map((insight, idx) => (
            <div 
              key={idx}
              className={`
                p-4 rounded-lg flex items-start gap-3
                ${insight.severity === 'high' ? 'bg-red-50' :
                  insight.severity === 'medium' ? 'bg-yellow-50' :
                  'bg-green-50'}
              `}
            >
              <AlertTriangle className={`
                w-5 h-5 mt-0.5
                ${insight.severity === 'high' ? 'text-red-600' :
                  insight.severity === 'medium' ? 'text-yellow-600' :
                  'text-green-600'}
              `} />
              <div>
                <p className={`font-medium ${
                  insight.severity === 'high' ? 'text-red-800' :
                  insight.severity === 'medium' ? 'text-yellow-800' :
                  'text-green-800'
                }`}>
                  {insight.title}
                </p>
                <p className={`text-sm ${
                  insight.severity === 'high' ? 'text-red-600' :
                  insight.severity === 'medium' ? 'text-yellow-600' :
                  'text-green-600'
                }`}>
                  {insight.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}