import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { buildDemoAccounts, buildDemoTransactions } from '@/lib/demo';
import { formatMoney } from '@/lib/format';
import { colors, fonts } from '@/theme';

export default function TransactionDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const transactions = buildDemoTransactions();
  const accounts = buildDemoAccounts();
  const tx = transactions.find((row) => row.id === id);

  if (!tx) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Opération' }} />
        <Text style={styles.missing}>Opération introuvable.</Text>
      </Screen>
    );
  }

  const account = accounts.find((row) => row.id === tx.accountId);
  const date = new Date(tx.date);
  const dateLabel = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Opération' }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Retour à la liste" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>← Retour</Text>
      </Pressable>

      <View style={styles.head}>
        <Text style={styles.kicker}>{tx.category?.name ?? 'Sans catégorie'}</Text>
        <Text style={styles.amount}>{formatMoney(tx.amount, tx.currency)}</Text>
        <Text style={styles.desc}>{tx.description ?? '—'}</Text>
      </View>

      <View style={styles.card}>
        <Row label="Date" value={dateLabel} />
        <Row label="Compte" value={account?.name ?? tx.accountId} />
        <Row label="Banque" value={account?.bank ?? '—'} />
        <Row label="Catégorie" value={tx.category?.name ?? 'Sans catégorie'} last />
      </View>

      <Pressable accessibilityRole="button" style={styles.action}>
        <Text style={styles.actionText}>Modifier la catégorie</Text>
      </Pressable>
      <Text style={styles.actionHint}>Cette action n’est pas encore disponible dans l’app mobile. Ouvrez le site pour la modifier.</Text>
    </Screen>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', paddingVertical: 8 },
  backText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 14 },
  missing: { fontFamily: fonts.regular, color: colors.muted, padding: 24 },
  head: { gap: 6, paddingTop: 12, paddingBottom: 16 },
  kicker: { fontFamily: fonts.bold, fontSize: 12, color: colors.muted, textTransform: 'uppercase', letterSpacing: 1 },
  amount: { fontFamily: fonts.black, fontSize: 40, color: colors.ink, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  desc: { fontFamily: fonts.semibold, fontSize: 18, color: colors.ink },
  card: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    gap: 12,
    minHeight: 48,
  },
  rowLast: { borderBottomWidth: 0 },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  rowValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, flexShrink: 1, textAlign: 'right' },
  action: {
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: colors.lime,
    borderWidth: 2,
    borderColor: colors.ink,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  actionText: { fontFamily: fonts.bold, color: colors.ink },
  actionHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, paddingHorizontal: 4, paddingTop: 8 },
});
