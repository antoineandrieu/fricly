import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { Screen } from '@/components/screen';
import { buildDemoBudgets } from '@/lib/demo';
import { formatMoney } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { BudgetStatus } from '@/types';

const STATUS_LABEL: Record<BudgetStatus, string> = {
  ON_TRACK: 'Dans le budget',
  NEAR_LIMIT: 'Proche de la limite',
  OVER_LIMIT: 'Budget dépassé',
};

export default function BudgetsScreen() {
  const budgets = useMemo(() => buildDemoBudgets(), []);

  if (budgets.length === 0) {
    return (
      <Screen>
        <Text style={styles.title}>Budgets</Text>
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Pas encore de budget</Text>
          <Text style={styles.emptyBody}>Posez un budget par catégorie sur le site, dans Budgets, pour suivre le mois en un coup d’œil.</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={styles.title}>Budgets</Text>
      <Text style={styles.lead}>Décembre 2026 · 4 catégories</Text>
      {budgets.map((budget) => {
        const ratio = budget.limit > 0 ? Math.min(1, budget.spent / budget.limit) : 0;
        const remaining = budget.limit - budget.spent;
        const fillWidth = `${Math.round(ratio * 100)}%`;
        const fillStyle =
          budget.status === 'OVER_LIMIT' ? styles.fillOver :
          budget.status === 'NEAR_LIMIT' ? styles.fillNear : styles.fillOnTrack;
        return (
          <Link key={budget.id} href={{ pathname: '/budgets/[id]', params: { id: budget.id } }} asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={`Budget ${budget.categoryName}, ${formatMoney(budget.spent, budget.currency)} sur ${formatMoney(budget.limit, budget.currency)}`} style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{budget.categoryName}</Text>
                <Text style={[styles.statusText, budget.status === 'NEAR_LIMIT' && styles.statusNear, budget.status === 'OVER_LIMIT' && styles.statusOver]}>{STATUS_LABEL[budget.status]}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, fillStyle, { width: fillWidth }]} />
              </View>
              <View style={styles.cardFoot}>
                <Text style={styles.cardAmount}>{formatMoney(budget.spent, budget.currency)} <Text style={styles.cardLimit}>sur {formatMoney(budget.limit, budget.currency)}</Text></Text>
                <Text style={styles.cardRemain}>{remaining >= 0 ? `Reste ${formatMoney(remaining, budget.currency)}` : `Dépassé de ${formatMoney(-remaining, budget.currency)}`}</Text>
              </View>
            </Pressable>
          </Link>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.black, fontSize: 30, color: colors.ink, letterSpacing: -0.8 },
  lead: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, marginBottom: 8 },
  empty: { padding: 24, alignItems: 'center', gap: 8 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  emptyBody: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, textAlign: 'center' },
  card: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    minHeight: 120,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  statusText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  statusNear: { color: '#7A4422' },
  statusOver: { color: '#7A1F1F' },
  barTrack: { height: 12, borderRadius: 999, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  fillOnTrack: { backgroundColor: colors.ink },
  fillNear: { backgroundColor: colors.apricot },
  fillOver: { backgroundColor: '#7A1F1F' },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  cardAmount: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
  cardLimit: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  cardRemain: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
});
