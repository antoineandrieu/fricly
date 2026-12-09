import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { Screen } from '@/components/screen';
import { buildDemoAccounts, buildDemoTransactions } from '@/lib/demo';
import { formatMoney } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { Transaction } from '@/types';

type FilterType = 'all' | 'income' | 'expense';

export default function TransactionsScreen() {
  const transactions = useMemo(() => buildDemoTransactions(), []);
  const accounts = useMemo(() => buildDemoAccounts(), []);
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [filterAccountId, setFilterAccountId] = useState<string | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState<string | 'all'>('all');
  const [sheetOpen, setSheetOpen] = useState(false);

  const accountName = (id: string) => accounts.find((account) => account.id === id)?.name ?? id;
  const categories = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => tx.category?.name && set.add(tx.category.name));
    return Array.from(set).sort();
  }, [transactions]);

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (filterType === 'income' && tx.amount <= 0) return false;
      if (filterType === 'expense' && tx.amount >= 0) return false;
      if (filterAccountId !== 'all' && tx.accountId !== filterAccountId) return false;
      if (filterCategory !== 'all' && tx.category?.name !== filterCategory) return false;
      return true;
    });
  }, [transactions, filterType, filterAccountId, filterCategory]);

  const groups = useMemo(() => groupByDate(filtered), [filtered]);

  const activeFilters = [
    filterType !== 'all' && { label: filterType === 'income' ? 'Revenus' : 'Dépenses' },
    filterAccountId !== 'all' && { label: accountName(filterAccountId) },
    filterCategory !== 'all' && { label: filterCategory },
  ].filter(Boolean) as { label: string }[];

  return (
    <Screen>
      <View style={styles.head}>
        <Text style={styles.title}>Opérations</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Filtrer les opérations" onPress={() => setSheetOpen(true)} style={styles.filterBtn}>
          <Text style={styles.filterBtnText}>Filtrer{activeFilters.length ? ` (${activeFilters.length})` : ''}</Text>
        </Pressable>
      </View>

      {activeFilters.length ? (
        <View style={styles.chipRow}>
          {activeFilters.map((f) => (
            <Text key={f.label} style={styles.chip}>{f.label}</Text>
          ))}
        </View>
      ) : null}

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Aucune opération</Text>
          <Text style={styles.emptyBody}>Ajustez les filtres, ou ajoutez une opération sur le site.</Text>
        </View>
      ) : null}

      {groups.map(({ date, items }) => (
        <View key={date} style={styles.group}>
          <Text style={styles.groupDate}>{formatDateLabel(date)}</Text>
          {items.map((tx) => (
            <Link key={tx.id} href={{ pathname: '/transactions/[id]', params: { id: tx.id } }} asChild>
              <Pressable accessibilityRole="link" accessibilityLabel={`${tx.description ?? 'Opération'}, ${formatMoney(tx.amount, tx.currency)}, ${tx.category?.name ?? 'Sans catégorie'}`} style={styles.row}>
                <View style={styles.rowLeft}>
                  <Text style={styles.rowDesc} numberOfLines={1}>{tx.description ?? '—'}</Text>
                  <Text style={styles.rowMeta}>{tx.category?.name ?? 'Sans catégorie'} · {accountName(tx.accountId)}</Text>
                </View>
                <Text style={[styles.rowAmount, tx.amount >= 0 ? styles.amountPos : styles.amountNeg]}>
                  {formatMoney(tx.amount, tx.currency)}
                </Text>
              </Pressable>
            </Link>
          ))}
        </View>
      ))}

      <Modal visible={sheetOpen} animationType="slide" transparent onRequestClose={() => setSheetOpen(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer les filtres" onPress={() => setSheetOpen(false)} style={styles.sheetBackdrop} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Filtrer les opérations</Text>

          <Text style={styles.filterLabel}>Type</Text>
          <View style={styles.pillRow}>
            {(['all', 'income', 'expense'] as FilterType[]).map((value) => (
              <Pressable key={value} accessibilityRole="button" onPress={() => setFilterType(value)} style={[styles.pill, filterType === value && styles.pillOn]}>
                <Text style={[styles.pillText, filterType === value && styles.pillTextOn]}>{value === 'all' ? 'Tout' : value === 'income' ? 'Revenus' : 'Dépenses'}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.filterLabel}>Compte</Text>
          <View style={styles.pillRow}>
            <Pressable accessibilityRole="button" onPress={() => setFilterAccountId('all')} style={[styles.pill, filterAccountId === 'all' && styles.pillOn]}>
              <Text style={[styles.pillText, filterAccountId === 'all' && styles.pillTextOn]}>Tous</Text>
            </Pressable>
            {accounts.map((account) => (
              <Pressable key={account.id} accessibilityRole="button" onPress={() => setFilterAccountId(account.id)} style={[styles.pill, filterAccountId === account.id && styles.pillOn]}>
                <Text style={[styles.pillText, filterAccountId === account.id && styles.pillTextOn]}>{account.name}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.filterLabel}>Catégorie</Text>
          <View style={styles.pillRow}>
            <Pressable accessibilityRole="button" onPress={() => setFilterCategory('all')} style={[styles.pill, filterCategory === 'all' && styles.pillOn]}>
              <Text style={[styles.pillText, filterCategory === 'all' && styles.pillTextOn]}>Toutes</Text>
            </Pressable>
            {categories.map((cat) => (
              <Pressable key={cat} accessibilityRole="button" onPress={() => setFilterCategory(cat)} style={[styles.pill, filterCategory === cat && styles.pillOn]}>
                <Text style={[styles.pillText, filterCategory === cat && styles.pillTextOn]}>{cat}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.sheetActions}>
            <Pressable accessibilityRole="button" onPress={() => { setFilterType('all'); setFilterAccountId('all'); setFilterCategory('all'); }} style={[styles.sheetBtn, styles.sheetBtnGhost]}>
              <Text style={styles.sheetBtnGhostText}>Réinitialiser</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setSheetOpen(false)} style={[styles.sheetBtn, styles.sheetBtnPrimary]}>
              <Text style={styles.sheetBtnPrimaryText}>Voir {filtered.length} opération{filtered.length > 1 ? 's' : ''}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function groupByDate(items: Transaction[]): Array<{ date: string; items: Transaction[] }> {
  const map = new Map<string, Transaction[]>();
  for (const tx of items) {
    const d = tx.date.slice(0, 10);
    const arr = map.get(d) ?? [];
    arr.push(tx);
    map.set(d, arr);
  }
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, list]) => ({ date, items: list }));
}

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const sameYear = d.getUTCFullYear() === today.getUTCFullYear();
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric', timeZone: 'UTC' });
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: { fontFamily: fonts.black, fontSize: 30, color: colors.ink, letterSpacing: -0.8 },
  filterBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  filterBtnText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.ink,
    backgroundColor: colors.lilac,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  empty: { padding: 24, alignItems: 'center', gap: 6 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  emptyBody: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, textAlign: 'center' },
  group: { gap: 6, marginTop: 4 },
  groupDate: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    minHeight: 56,
  },
  rowLeft: { flex: 1, gap: 2 },
  rowDesc: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  rowMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  rowAmount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  amountPos: { color: colors.ink },
  amountNeg: { color: colors.ink },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(35,27,44,0.45)' },
  sheet: {
    backgroundColor: colors.canvas,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 36,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 14,
  },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 6 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  filterLabel: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 4,
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  pillOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  pillText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  pillTextOn: { color: colors.canvas },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  sheetBtn: { minHeight: 48, borderRadius: 999, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center', flex: 1 },
  sheetBtnGhost: { borderWidth: 1, borderColor: colors.line },
  sheetBtnGhostText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  sheetBtnPrimary: { backgroundColor: colors.lime, borderWidth: 2, borderColor: colors.ink },
  sheetBtnPrimaryText: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
});
