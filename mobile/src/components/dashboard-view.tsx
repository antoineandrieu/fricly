import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRef } from 'react';

import { WalletMascot } from '@/components/wallet-mascot';
import { balanceFreshnessLabel, formatMoney, formatMonth, formatMonthShort, monthVerdict } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { BudgetStatus, DashboardSnapshot } from '@/types';

const BUDGET_LABEL: Record<BudgetStatus, string> = {
  ON_TRACK: 'Dans le budget',
  NEAR_LIMIT: 'Proche de la limite',
  OVER_LIMIT: 'Budget dépassé',
};

export function DashboardView({
  snapshot,
  onPrevious,
  onNext,
  nextDisabled,
}: {
  snapshot: DashboardSnapshot;
  onPrevious: () => void;
  onNext: () => void;
  nextDisabled: boolean;
}) {
  const previousPeak = useRef(1);
  const currentPeak = Math.max(...snapshot.trends.flatMap((row) => [row.income, row.expenses]), 1);
  const peak = Math.max(previousPeak.current, currentPeak);
  previousPeak.current = peak;
  const flowsUnavailable = snapshot.availability.flows === 'unavailable' || snapshot.flows.unavailable;
  const budgetsUnavailable = snapshot.availability.budgets === 'unavailable';

  return (
    <View style={styles.stack}>
      <View style={styles.periodRow}>
        <Text style={styles.period}>{formatMonth(snapshot.period)}</Text>
        <View style={styles.periodActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mois précédent" onPress={onPrevious} style={({ pressed }) => [styles.periodButton, pressed && styles.pressed]}>
            <Text style={styles.periodButtonText}>Précédent</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Mois suivant" disabled={nextDisabled} onPress={onNext} style={({ pressed }) => [styles.periodButton, nextDisabled && styles.disabled, pressed && styles.pressed]}>
            <Text style={styles.periodButtonText}>Suivant</Text>
          </Pressable>
        </View>
      </View>

      {!flowsUnavailable ? (
        <Text style={styles.verdict}>{monthVerdict(snapshot.flows.income, snapshot.flows.expenses, snapshot.flows.currency)}</Text>
      ) : null}

      <View style={styles.balance}>
        <View style={styles.balanceCopy}>
          <Text style={styles.label}>Solde total</Text>
          <Text style={styles.balanceAmount}>{snapshot.balance && snapshot.availability.balance === 'available' ? formatMoney(snapshot.balance.amount, snapshot.balance.currency) : 'Pas disponible pour le moment.'}</Text>
          {snapshot.balance && snapshot.availability.balance === 'available' && balanceFreshnessLabel(snapshot.balance.asOf, snapshot.balance.stale) ? (
            <Text style={styles.caption}>{balanceFreshnessLabel(snapshot.balance.asOf, snapshot.balance.stale)}</Text>
          ) : null}
        </View>
        <WalletMascot width={96} height={80} />
      </View>

      <View style={styles.split}>
        <View style={styles.flow}>
          <Text style={styles.label}>Revenus</Text>
          <Text style={styles.flowAmount}>{flowsUnavailable ? 'Pas disponible pour le moment.' : formatMoney(snapshot.flows.income, snapshot.flows.currency)}</Text>
        </View>
        <View style={styles.flow}>
          <Text style={styles.label}>Dépenses</Text>
          <Text style={styles.flowAmount}>{flowsUnavailable ? 'Pas disponible pour le moment.' : formatMoney(snapshot.flows.expenses, snapshot.flows.currency)}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Revenus et dépenses</Text>
        <Text style={styles.caption}>Six derniers mois</Text>
        {flowsUnavailable ? <Text style={styles.caption}>Pas disponible pour le moment.</Text> : snapshot.trends.length === 0 ? <Text style={styles.caption}>Pas encore assez d’opérations pour comparer les mois.</Text> : (
        <>
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.swatch, styles.incomeBar]} />
            <Text style={styles.caption}>Revenus</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.swatch, styles.expenseBar]} />
            <Text style={styles.caption}>Dépenses</Text>
          </View>
        </View>
        <View
          accessible
          accessibilityLabel={snapshot.trends.map((row) => `${formatMonth(row.month)} : revenus ${formatMoney(row.income, row.currency)}, dépenses ${formatMoney(row.expenses, row.currency)}`).join('. ')}
          style={styles.chart}
        >
          {snapshot.trends.map((row) => (
            <View key={row.month} style={styles.chartColumn}>
              <View style={styles.bars}>
                <View style={[styles.bar, styles.incomeBar, { height: row.income > 0 ? Math.max(4, (row.income / peak) * 96) : 0, borderWidth: row.income > 0 ? 1 : 0 }]} />
                <View style={[styles.bar, styles.expenseBar, { height: row.expenses > 0 ? Math.max(4, (row.expenses / peak) * 96) : 0, borderWidth: row.expenses > 0 ? 1 : 0 }]} />
              </View>
              <Text style={styles.chartLabel}>{formatMonthShort(row.month)}</Text>
            </View>
          ))}
        </View>
        </>
        )}
      </View>

      <View style={[styles.card, styles.lilac]}>
        <Text style={styles.cardTitle}>Budgets</Text>
        {budgetsUnavailable ? <Text style={styles.caption}>Pas disponible pour le moment.</Text> : snapshot.budgets.length === 0 ? <Text style={styles.caption}>Pas encore de budget. Posez-en un sur le site, dans Budgets.</Text> : snapshot.budgets.map((budget) => {
          const width = budget.limit > 0 ? Math.min(100, (budget.spent / budget.limit) * 100) : 0;
          return (
            <View key={budget.id} style={styles.budget}>
              <View style={styles.budgetLine}>
                <Text style={styles.budgetName}>{budget.categoryName}</Text>
                <Text style={styles.budgetMoney}>{formatMoney(budget.spent, budget.currency)} / {formatMoney(budget.limit, budget.currency)}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, budget.status === 'NEAR_LIMIT' ? styles.fillApricot : styles.fillInk, { width: `${width}%` }]} />
              </View>
              <Text style={styles.budgetStatus}>{BUDGET_LABEL[budget.status]}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Dernières opérations</Text>
        {snapshot.recentTransactions.length === 0 ? <Text style={styles.caption}>Aucune opération ce mois-ci.</Text> : snapshot.recentTransactions.map((transaction) => (
          <View key={transaction.id} style={styles.transaction}>
            <View style={styles.transactionCopy}>
              <Text style={styles.budgetName}>{transaction.description ?? 'Sans libellé'}</Text>
              <Text style={styles.caption}>{transaction.category?.name ?? 'Non classée'} · {new Date(transaction.date).toLocaleDateString('fr-FR')}</Text>
            </View>
            <Text style={styles.transactionAmount}>{formatMoney(transaction.amount, transaction.currency)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  periodRow: { gap: 10 },
  period: { fontFamily: fonts.black, fontSize: 28, color: colors.ink, textTransform: 'capitalize' },
  verdict: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink },
  periodActions: { flexDirection: 'row', gap: 8 },
  periodButton: { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(35,27,44,0.3)', alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.lilac },
  periodButtonText: { fontFamily: fonts.semibold, color: colors.ink },
  disabled: { opacity: 0.4 },
  balance: { backgroundColor: colors.lime, borderRadius: 28, padding: 20, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  balanceCopy: { flex: 1, gap: 6 },
  label: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 14 },
  balanceAmount: { fontFamily: fonts.black, fontSize: 36, color: colors.ink, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  split: { flexDirection: 'row', gap: 10 },
  flow: { flex: 1, backgroundColor: colors.white, borderRadius: 24, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 6 },
  flowAmount: { fontFamily: fonts.black, fontSize: 22, color: colors.ink, fontVariant: ['tabular-nums'] },
  card: { backgroundColor: colors.white, borderRadius: 28, borderWidth: 1, borderColor: colors.line, padding: 18, gap: 10 },
  lilac: { backgroundColor: colors.lilac },
  cardTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  caption: { fontFamily: fonts.regular, color: colors.muted, fontSize: 13 },
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3, borderWidth: 1, borderColor: colors.ink },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, marginTop: 8 },
  chartColumn: { flex: 1, alignItems: 'center', gap: 6 },
  bars: { height: 96, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 8, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderWidth: 1, borderColor: colors.ink },
  incomeBar: { backgroundColor: colors.lime },
  expenseBar: { backgroundColor: colors.apricot },
  chartLabel: { fontFamily: fonts.semibold, fontSize: 11, color: colors.ink, textTransform: 'capitalize' },
  budget: { gap: 4 },
  budgetLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  budgetName: { fontFamily: fonts.semibold, color: colors.ink, flexShrink: 1 },
  budgetMoney: { fontFamily: fonts.regular, color: colors.ink, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 999, backgroundColor: colors.white, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 999 },
  fillInk: { backgroundColor: colors.ink },
  fillApricot: { backgroundColor: colors.apricot },
  budgetStatus: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },
  transaction: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
  transactionCopy: { flex: 1, gap: 2 },
  transactionAmount: { fontFamily: fonts.bold, color: colors.ink, fontVariant: ['tabular-nums'] },
});
