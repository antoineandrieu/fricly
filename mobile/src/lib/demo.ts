import type { Account, Budget, DashboardSnapshot, HouseholdMember, Transaction } from '@/types';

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
      { id: 'demo-1', accountId: 'demo-joint', description: 'Marché du samedi', amount: -48.2, currency: 'EUR', date: day(2), category: { name: 'Courses' } },
      { id: 'demo-2', accountId: 'demo-visa', description: 'Pass bus mensuel', amount: -35, currency: 'EUR', date: day(3), category: { name: 'Transport' } },
      { id: 'demo-3', accountId: 'demo-joint', description: 'Croissants du dimanche', amount: -4.5, currency: 'EUR', date: day(4), category: { name: 'Courses' } },
    ],
    availability: { balance: 'available', flows: 'available', budgets: 'available' },
  };
}

/** Demo accounts — used in the accounts screen and to label transactions. */
export function buildDemoAccounts(): Account[] {
  return [
    {
      id: 'demo-joint',
      name: 'Compte joint',
      bank: 'Crédit Mutuel',
      currency: 'EUR',
      type: 'checking',
      balance: 5420.18,
      access: [{ userId: 'me', role: 'OWNER' }, { userId: 'frere', role: 'VIEWER' }],
      lastSync: new Date().toISOString(),
    },
    {
      id: 'demo-visa',
      name: 'Carte Visa',
      bank: 'BNP Paribas',
      currency: 'EUR',
      type: 'credit',
      balance: 3000.00,
      access: [{ userId: 'me', role: 'OWNER' }],
      lastSync: new Date().toISOString(),
    },
    {
      id: 'demo-livret',
      name: 'Livret A',
      bank: 'La Banque Postale',
      currency: 'EUR',
      type: 'savings',
      balance: 3200.00,
      access: [{ userId: 'me', role: 'OWNER' }],
      lastSync: null,
    },
  ];
}

/** Demo budgets — used in the budgets screen. */
export function buildDemoBudgets(): Budget[] {
  return [
    { id: 'demo-courses', categoryId: 'demo-courses', categoryName: 'Courses', spent: 485, limit: 600, currency: 'EUR', status: 'ON_TRACK', period: '2026-12' },
    { id: 'demo-transport', categoryId: 'demo-transport', categoryName: 'Transport', spent: 120, limit: 250, currency: 'EUR', status: 'ON_TRACK', period: '2026-12' },
    { id: 'demo-loyer', categoryId: 'demo-loyer', categoryName: 'Logement', spent: 1100, limit: 1200, currency: 'EUR', status: 'NEAR_LIMIT', period: '2026-12' },
    { id: 'demo-sorties', categoryId: 'demo-sorties', categoryName: 'Sorties', spent: 0, limit: 150, currency: 'EUR', status: 'ON_TRACK', period: '2026-12' },
  ];
}

/** Demo transactions — used in the transactions screen. */
export function buildDemoTransactions(): Transaction[] {
  const dec = (d: number) => new Date(Date.UTC(2026, 11, d)).toISOString();
  return [
    { id: 'tx-1', accountId: 'demo-joint', description: 'Salaire', amount: 2400, currency: 'EUR', date: dec(1), category: null },
    { id: 'tx-2', accountId: 'demo-joint', description: 'Salaire partenaire', amount: 2450, currency: 'EUR', date: dec(1), category: null },
    { id: 'tx-3', accountId: 'demo-visa', description: 'Loyer', amount: -1100, currency: 'EUR', date: dec(2), category: { name: 'Logement' } },
    { id: 'tx-4', accountId: 'demo-joint', description: 'Marché du samedi', amount: -48.2, currency: 'EUR', date: dec(2), category: { name: 'Courses' } },
    { id: 'tx-5', accountId: 'demo-joint', description: 'Boulangerie', amount: -4.5, currency: 'EUR', date: dec(3), category: { name: 'Courses' } },
    { id: 'tx-6', accountId: 'demo-visa', description: 'Pass Navigo', amount: -35, currency: 'EUR', date: dec(3), category: { name: 'Transport' } },
    { id: 'tx-7', accountId: 'demo-joint', description: 'Marché du samedi', amount: -52.7, currency: 'EUR', date: dec(9), category: { name: 'Courses' } },
    { id: 'tx-8', accountId: 'demo-visa', description: 'Cinéma', amount: -22, currency: 'EUR', date: dec(10), category: { name: 'Sorties' } },
    { id: 'tx-9', accountId: 'demo-joint', description: 'Pharmacie', amount: -18.4, currency: 'EUR', date: dec(11), category: { name: 'Santé' } },
    { id: 'tx-10', accountId: 'demo-joint', description: 'Épicerie', amount: -63.1, currency: 'EUR', date: dec(13), category: { name: 'Courses' } },
    { id: 'tx-11', accountId: 'demo-visa', description: 'Essence', amount: -55, currency: 'EUR', date: dec(14), category: { name: 'Transport' } },
    { id: 'tx-12', accountId: 'demo-joint', description: 'Restaurant', amount: -38, currency: 'EUR', date: dec(16), category: { name: 'Sorties' } },
    { id: 'tx-13', accountId: 'demo-joint', description: 'Marché du samedi', amount: -47.9, currency: 'EUR', date: dec(16), category: { name: 'Courses' } },
    { id: 'tx-14', accountId: 'demo-visa', description: 'Abonnement transports', amount: -35, currency: 'EUR', date: dec(20), category: { name: 'Transport' } },
    { id: 'tx-15', accountId: 'demo-joint', description: 'Coiffeur', amount: -32, currency: 'EUR', date: dec(22), category: { name: 'Soins' } },
  ];
}

/** Demo household members — used in the famille screen. */
export function buildDemoMembers(): HouseholdMember[] {
  return [
    { id: 'me', user: { name: 'Vous', email: 'demo@fricly.com' }, role: 'ADMIN' },
    { id: 'partenaire', user: { name: 'Partenaire', email: 'partenaire@fricly.com' }, role: 'MEMBER' },
    { id: 'frere', user: { name: 'Frère', email: 'frere@fricly.com' }, role: 'VIEWER' },
  ];
}
