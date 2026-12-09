import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { buildDemoBudgets, buildDemoTransactions } from '@/lib/demo';
import { formatMoney } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { BudgetStatus } from '@/types';

const STATUS_LABEL: Record<BudgetStatus, string> = {
  ON_TRACK: 'Dans le budget',
  NEAR_LIMIT: 'Proche de la limite',
  OVER_LIMIT: 'Budget dépassé',
};

export default function BudgetDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const budgets = buildDemoBudgets();
  const budget = budgets.find((row) => row.id === id);

  if (!budget) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Budget' }} />
        <Text style={styles.missing}>Budget introuvable.</Text>
      </Screen>
    );
  }

  const transactions = buildDemoTransactions().filter((tx) => tx.category?.name === budget.categoryName);
  const ratio = budget.limit > 0 ? Math.min(1, budget.spent / budget.limit) : 0;
  const remaining = budget.limit - budget.spent;
  const fillStyle = budget.status === 'OVER_LIMIT' ? styles.fillOver : budget.status === 'NEAR_LIMIT' ? styles.fillNear : styles.fillOnTrack;
  const ratioPct = Math.round(ratio * 100);

  return (
    <Screen>
      <Stack.Screen options={{ title: budget.categoryName }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Retour aux budgets" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>← Retour</Text>
      </Pressable>

      <View style={styles.head}>
        <Text style={styles.kicker}>Budget</Text>
        <Text style={styles.title}>{budget.categoryName}</Text>
        <Text style={styles.period}>Décembre 2026</Text>
      </View>

      <View style={styles.summary}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Dépensé</Text>
          <Text style={styles.summaryValue}>{formatMoney(budget.spent, budget.currency)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Prévu</Text>
          <Text style={styles.summaryValue}>{formatMoney(budget.limit, budget.currency)}</Text>
        </View>
        <View style={[styles.summaryRow, styles.summaryRowLast]}>
          <Text style={styles.summaryLabel}>{remaining >= 0 ? 'Reste' : 'Dépassé de'}</Text>
          <Text style={[styles.summaryValue, remaining < 0 && styles.overValue]}>{formatMoney(Math.abs(remaining), budget.currency)}</Text>
        </View>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, fillStyle, { width: `${ratioPct}%` }]} />
        </View>
        <Text style={styles.ratioText}>{ratioPct}% utilisé · {STATUS_LABEL[budget.status]}</Text>
      </View>

      <Text style={styles.sectionTitle}>Opérations de la catégorie</Text>
      {transactions.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Aucune opération sur ce budget</Text>
          <Text style={styles.emptyBody}>Les dépenses classées « {budget.categoryName} » apparaîtront ici.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {transactions.map((tx) => (
            <View key={tx.id} style={styles.listRow}>
              <View style={styles.listLeft}>
                <Text style={styles.listDesc} numberOfLines={1}>{tx.description ?? '—'}</Text>
                <Text style={styles.listDate}>{new Date(tx.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</Text>
              </View>
              <Text style={styles.listAmount}>{formatMoney(tx.amount, tx.currency)}</Text>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', paddingVertical: 8 },
  backText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 14 },
  missing: { fontFamily: fonts.regular, color: colors.muted, padding: 24 },
  head: { gap: 4, paddingTop: 12, paddingBottom: 8 },
  kicker: { fontFamily: fonts.bold, fontSize: 12, color: colors.muted, textTransform: 'uppercase', letterSpacing: 1 },
  title: { fontFamily: fonts.black, fontSize: 30, color: colors.ink, letterSpacing: -0.8 },
  period: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  summary: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingVertical: 4,
  },
  summaryRowLast: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 10, marginTop: 4 },
  summaryLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  summaryValue: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
  overValue: { color: '#7A1F1F' },
  barTrack: { height: 12, borderRadius: 999, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', marginTop: 4 },
  barFill: { height: '100%', borderRadius: 999 },
  fillOnTrack: { backgroundColor: colors.ink },
  fillNear: { backgroundColor: colors.apricot },
  fillOver: { backgroundColor: '#7A1F1F' },
  ratioText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 16,
    marginBottom: 6,
  },
  empty: { padding: 16, gap: 6, alignItems: 'center' },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  emptyBody: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, textAlign: 'center' },
  list: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    minHeight: 48,
    gap: 12,
  },
  listLeft: { flex: 1 },
  listDesc: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  listDate: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  listAmount: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
});
