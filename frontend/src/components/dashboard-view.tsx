'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi } from '@/contexts/dashboard-context';
import { balanceFreshnessLabel, formatMoney, formatMonth, monthVerdict } from '@/lib/format';
import { buildDemoSnapshot } from '@/lib/demo-dashboard';
import type { DashboardSnapshot } from '@/types';
import { DataState, type DataStatus } from '@/components/ui/data-state';
import { PeriodPicker } from '@/components/ui/period-picker';
import { CategoryMark, WelcomeMascot } from '@/components/ui/brand';

const BUDGET_LABELS = { ON_TRACK: 'Dans le budget', NEAR_LIMIT: 'Proche de la limite', OVER_LIMIT: 'Budget dépassé' } as const;
const BUDGET_BAR = { ON_TRACK: 'bg-fricly-ink', NEAR_LIMIT: 'bg-fricly-apricot', OVER_LIMIT: 'bg-fricly-ink' } as const;

function currentPeriod(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

const card = 'rounded-3xl border border-fricly-ink/10 p-5 sm:p-6';
const money = 'tabular-nums font-black tracking-tight';

function shortMonth(period: string) {
  const [year, month] = period.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)))
    .replace('.', '');
}

function TrendTip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { month: string; income: number; expenses: number; currency: string } }> }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-2xl border border-fricly-ink/10 bg-white px-3 py-2 text-sm text-fricly-ink">
      <p className="font-semibold capitalize">{formatMonth(row.month)}</p>
      <p>Revenus {formatMoney(row.income, row.currency)}</p>
      <p>Dépenses {formatMoney(row.expenses, row.currency)}</p>
    </div>
  );
}

export function DashboardView({ demoOnly = false }: { demoOnly?: boolean }) {
  const api = useApi();
  const maxPeriod = currentPeriod();
  const [period, setPeriod] = useState(maxPeriod);
  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [demoToggle, setDemo] = useState(false);
  const demo = demoOnly || demoToggle;

  const load = useCallback(async () => {
    if (demo) {
      setData(buildDemoSnapshot(period));
      setStatus('ready');
      return;
    }
    setStatus('loading');
    try {
      setData(await api.getDashboard(period));
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [period, demo]);

  useEffect(() => { load(); }, [load]);

  const part = (availability: 'available' | 'unavailable'): DataStatus => (status !== 'ready' ? status : availability === 'available' ? 'ready' : 'unavailable');
  const balanceStatus = part(data?.availability.balance ?? 'unavailable');
  const flowsStatus = part(data?.availability.flows ?? 'unavailable');
  const budgetsStatus: DataStatus = status !== 'ready' ? status : data!.availability.budgets === 'unavailable' ? 'unavailable' : data!.budgets.length === 0 ? 'empty' : 'ready';
  const recentStatus: DataStatus = status !== 'ready' ? status : data!.recentTransactions.length === 0 ? 'empty' : 'ready';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Vue d’ensemble</h1>
          <p className="mt-1 text-sm capitalize text-fricly-ink/70">{formatMonth(period)}</p>
          {status === 'ready' && data && data.availability.flows === 'available' && (
            <p className="mt-2 max-w-xl text-lg font-semibold">{monthVerdict(data.flows.income, data.flows.expenses, data.flows.currency)}</p>
          )}
        </div>
        <PeriodPicker value={period} max={maxPeriod} onChange={setPeriod} />
      </div>

      {demo ? (
        <div role="status" aria-label="Mode démo" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-fricly-ink bg-fricly-apricot/40 p-4 text-sm font-semibold">
          <p>Mode démo : données fictives, rien n’est enregistré.</p>
          {!demoOnly && <button type="button" onClick={() => setDemo(false)} className="min-h-11 rounded-full bg-fricly-ink px-4 font-semibold text-fricly-canvas">Revenir à mes données</button>}
        </div>
      ) : api.mode === 'demo' ? null : (
        <button type="button" onClick={() => setDemo(true)} className="min-h-11 rounded-full border border-fricly-ink/30 px-4 text-sm font-semibold hover:bg-fricly-lilac">Voir un exemple</button>
      )}

      {status === 'error' ? (
        <section className={`${card} bg-white`}><DataState status="error" loadingText="Chargement du foyer…" label="Vue d’ensemble" onRetry={load}>{null}</DataState></section>
      ) : (
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          <section aria-labelledby="balance-title" className={`${card} relative min-h-[7rem] overflow-hidden bg-fricly-lime`}>
            <h2 id="balance-title" className="text-sm font-semibold">Solde total</h2>
            <div className="mt-3 pr-16 min-[360px]:pr-24 sm:pr-36">
              <DataState status={balanceStatus} loadingText="Chargement du foyer…" label="Solde" onRetry={load}>
                {data?.balance && <p className={`${money} text-3xl min-[400px]:text-4xl sm:text-6xl`}>{formatMoney(data.balance.amount, data.balance.currency)}</p>}
                {data?.balance && balanceFreshnessLabel(data.balance.asOf, Boolean(data.balance.stale)) && (
                  <p className="mt-1 text-sm">{balanceFreshnessLabel(data.balance.asOf, Boolean(data.balance.stale))}</p>
                )}
              </DataState>
            </div>
            <WelcomeMascot className="pointer-events-none absolute bottom-3 right-3 h-auto w-16 min-[360px]:w-24 sm:w-36" sizes="(min-width: 640px) 144px, (min-width: 360px) 96px, 64px" />
          </section>

          <section aria-labelledby="trend-title" className={`${card} bg-white`}>
            <h2 id="trend-title" className="text-lg font-bold">Revenus et dépenses</h2>
            <p className="text-sm text-fricly-ink/70">Six derniers mois</p>
            <DataState status={flowsStatus === 'unavailable' ? 'unavailable' : status === 'ready' && data!.trends.length === 0 ? 'empty' : flowsStatus} loadingText="Chargement du foyer…" label="Graphique" emptyText="Pas encore assez d’opérations pour comparer les mois." onRetry={load}>
              {data && (
                <>
                  <ul className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
                    <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-fricly-ink bg-fricly-lime" aria-hidden="true" />Revenus</li>
                    <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-fricly-ink bg-fricly-apricot" aria-hidden="true" />Dépenses</li>
                  </ul>
                  <div className="mt-4 h-64" aria-hidden="true">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.trends}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#231B2C22" vertical={false} />
                        <XAxis dataKey="month" tickFormatter={shortMonth} tick={{ fontSize: 12 }} stroke="#231B2C" />
                        <YAxis tick={{ fontSize: 12 }} stroke="#231B2C" width={48} />
                        <Tooltip content={<TrendTip />} />
                        <Bar dataKey="income" name="Revenus" fill="#D8F781" stroke="#231B2C" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="expenses" name="Dépenses" fill="#F7B58F" stroke="#231B2C" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sr-only"><table>
                    <caption>Revenus et dépenses par mois</caption>
                    <thead><tr><th>Mois</th><th>Revenus</th><th>Dépenses</th></tr></thead>
                    <tbody>{data.trends.map((row) => <tr key={row.month}><td>{formatMonth(row.month)}</td><td>{formatMoney(row.income, row.currency)}</td><td>{formatMoney(row.expenses, row.currency)}</td></tr>)}</tbody>
                  </table></div>
                </>
              )}
            </DataState>
          </section>
        </div>

        <div className="min-w-0 space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 xl:grid-cols-2">
            <section aria-labelledby="income-title" className={`${card} bg-white`}>
              <h2 id="income-title" className="flex items-center gap-1 text-sm font-semibold"><ArrowUpRight aria-hidden="true" size={16} />Revenus</h2>
              <div className="mt-2"><DataState status={flowsStatus} loadingText="Chargement du foyer…" label="Revenus" onRetry={load}>{data && <p className={`${money} text-xl sm:text-2xl`}>{formatMoney(data.flows.income, data.flows.currency)}</p>}</DataState></div>
            </section>
            <section aria-labelledby="expenses-title" className={`${card} bg-white`}>
              <h2 id="expenses-title" className="flex items-center gap-1 text-sm font-semibold"><ArrowDownRight aria-hidden="true" size={16} />Dépenses</h2>
              <div className="mt-2"><DataState status={flowsStatus} loadingText="Chargement du foyer…" label="Dépenses" onRetry={load}>{data && <p className={`${money} text-xl sm:text-2xl`}>{formatMoney(data.flows.expenses, data.flows.currency)}</p>}</DataState></div>
            </section>
          </div>

          <section aria-labelledby="budgets-title" className={`${card} bg-fricly-lilac`}>
            <h2 id="budgets-title" className="text-lg font-bold">Budgets</h2>
            <div className="mt-3">
              <DataState status={budgetsStatus} loadingText="Chargement du foyer…" label="Budgets" emptyText="Pas encore de budget. Ouvrez Budgets pour en poser un." onRetry={load}>
                <ul className="space-y-4">
                  {data?.budgets.map((budget) => (
                    <li key={budget.id}>
                      <div className="flex justify-between gap-2 text-sm"><p className="flex items-center font-semibold"><CategoryMark category={{ id: budget.categoryId, name: budget.categoryName }} className="mr-2" />{budget.categoryName}</p><p className="tabular-nums">{formatMoney(budget.spent, budget.currency)} / {formatMoney(budget.limit, budget.currency)}</p></div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white"><div className={`h-full rounded-full ${BUDGET_BAR[budget.status]}`} style={{ width: `${budget.limit > 0 ? Math.min(100, (budget.spent / budget.limit) * 100) : 0}%` }} /></div>
                      <p className="mt-1 text-xs font-semibold">{BUDGET_LABELS[budget.status]}</p>
                    </li>
                  ))}
                </ul>
              </DataState>
            </div>
          </section>

          <section aria-labelledby="recent-title" className={`${card} bg-white`}>
            <h2 id="recent-title" className="text-lg font-bold">Dernières opérations</h2>
            <div className="mt-3">
              <DataState status={recentStatus} loadingText="Chargement du foyer…" label="Opérations" emptyText="Aucune opération ce mois-ci." onRetry={load}>
                <ul className="divide-y divide-fricly-ink/10">
                  {data?.recentTransactions.map((transaction) => (
                    <li key={transaction.id} className="flex items-center justify-between gap-3 py-3">
                      <CategoryMark category={transaction.category} className="h-6 w-6" />
                      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{transaction.description ?? 'Sans libellé'}</p><p className="text-xs text-fricly-ink/70">{transaction.category?.name ?? 'Non classée'} · {new Date(transaction.date).toLocaleDateString('fr-FR')}</p></div>
                      <p className="shrink-0 font-bold tabular-nums">{formatMoney(transaction.amount, transaction.currency)}</p>
                    </li>
                  ))}
                </ul>
              </DataState>
            </div>
          </section>
        </div>
      </div>
      )}
    </div>
  );
}
