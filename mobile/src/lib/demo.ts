import type { DashboardSnapshot } from '@/types';

/** Fictional figures only. Never merged with real data and never written back. */
export function buildDemoSnapshot(period: string): DashboardSnapshot {
  const [year, month] = period.split('-').map(Number);
  const trends = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (5 - index), 1));
    return {
      month: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`,
      income: [4700, 4850, 4800, 4900, 4780, 4850][index],
      expenses: [3100, 3420, 2980, 3350, 3210, 3275][index],
      currency: 'EUR',
    };
  });
  const day = (date: number) => new Date(Date.UTC(year, month - 1, date)).toISOString();
  return {
    period,
    balance: { amount: 8420, currency: 'EUR', asOf: new Date().toISOString(), stale: false },
    flows: { income: 4850, expenses: 3275, currency: 'EUR', unavailable: false },
    trends,
    budgets: [
      { id: 'demo-courses', categoryId: 'demo-courses', categoryName: 'Courses', spent: 485, limit: 600, currency: 'EUR', status: 'ON_TRACK' },
      { id: 'demo-transport', categoryId: 'demo-transport', categoryName: 'Transport', spent: 120, limit: 250, currency: 'EUR', status: 'ON_TRACK' },
    ],
    recentTransactions: [
      { id: 'demo-1', accountId: 'demo', description: 'Marché du samedi', amount: -48.2, currency: 'EUR', date: day(2), category: { name: 'Courses' } },
      { id: 'demo-2', accountId: 'demo', description: 'Pass bus mensuel', amount: -35, currency: 'EUR', date: day(3), category: { name: 'Transport' } },
      { id: 'demo-3', accountId: 'demo', description: 'Croissants du dimanche', amount: -4.5, currency: 'EUR', date: day(4), category: { name: 'Courses' } },
    ],
    availability: { balance: 'available', flows: 'available', budgets: 'available' },
  };
}
