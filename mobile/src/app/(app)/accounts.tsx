import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { buildDemoAccounts } from '@/lib/demo';
import { formatMoney } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { Account, AccountType } from '@/types';

const TYPE_LABEL: Record<AccountType, string> = {
  checking: 'Compte courant',
  savings: 'Épargne',
  credit: 'Carte',
  cash: 'Espèces',
};

export default function AccountsScreen() {
  const accounts = useMemo(() => buildDemoAccounts(), []);
  const total = accounts.reduce((sum, a) => sum + a.balance, 0);

  return (
    <Screen>
      <Text style={styles.title}>Comptes</Text>
      <View style={styles.totalBox}>
        <Text style={styles.totalLabel}>Total des comptes</Text>
        <Text style={styles.totalAmount}>{formatMoney(total, 'EUR')}</Text>
        <Text style={styles.totalMeta}>{accounts.length} comptes</Text>
      </View>

      {accounts.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Aucun compte</Text>
          <Text style={styles.emptyBody}>Ajoutez un compte depuis le site, dans Comptes, pour voir vos soldes ici.</Text>
        </View>
      ) : (
        accounts.map((account) => <AccountCard key={account.id} account={account} />)
      )}

      <Pressable accessibilityRole="button" style={styles.helpBtn}>
        <Text style={styles.helpBtnText}>Ajouter un compte</Text>
      </Pressable>
      <Text style={styles.helpHint}>Pour le moment, l’app mobile lit les comptes déjà ajoutés. La création de compte se fait sur le site.</Text>
    </Screen>
  );
}

function AccountCard({ account }: { account: Account }) {
  const shared = account.access.some((row) => row.role === 'VIEWER');
  const lastSyncLabel = account.lastSync
    ? `Synchronisé le ${new Date(account.lastSync).toLocaleDateString('fr-FR')}`
    : 'Jamais synchronisé';
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardType}>{TYPE_LABEL[account.type]}</Text>
          <Text style={styles.cardName}>{account.name}</Text>
          <Text style={styles.cardBank}>{account.bank}</Text>
        </View>
        <Text style={styles.cardAmount}>{formatMoney(account.balance, account.currency)}</Text>
      </View>
      <View style={styles.cardMeta}>
        <Text style={styles.cardMetaText}>{lastSyncLabel}</Text>
        {shared ? <Text style={styles.sharedBadge}>Partagé</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.black, fontSize: 30, color: colors.ink, letterSpacing: -0.8 },
  totalBox: {
    backgroundColor: colors.lilac,
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  totalLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink, textTransform: 'uppercase', letterSpacing: 0.6 },
  totalAmount: { fontFamily: fonts.black, fontSize: 30, color: colors.ink, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  totalMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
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
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  cardType: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  cardName: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink, marginTop: 2 },
  cardBank: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  cardAmount: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  cardMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 10 },
  cardMetaText: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  sharedBadge: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.ink,
    backgroundColor: colors.lilac,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  helpBtn: {
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: colors.lime,
    borderWidth: 2,
    borderColor: colors.ink,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  helpBtnText: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  helpHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, paddingHorizontal: 4, paddingTop: 8, textAlign: 'center' },
});
