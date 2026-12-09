import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { buildDemoAccounts, buildDemoMembers } from '@/lib/demo';
import { colors, fonts } from '@/theme';
import type { HouseholdRole } from '@/types';

const ROLE_LABEL: Record<HouseholdRole, string> = {
  ADMIN: 'Propriétaire',
  MEMBER: 'Membre',
  VIEWER: 'Lecteur',
  CHILD: 'Enfant',
};

export default function FamilleScreen() {
  const members = useMemo(() => buildDemoMembers(), []);
  const accounts = useMemo(() => buildDemoAccounts(), []);

  const sharedAccounts = accounts.filter((account) => account.access.some((row) => row.role === 'VIEWER'));

  return (
    <Screen>
      <Text style={styles.title}>Famille</Text>
      <Text style={styles.lead}>Qui a accès au foyer et à quels comptes.</Text>

      <Text style={styles.sectionTitle}>Membres du foyer</Text>
      <View style={styles.list}>
        {members.map((member) => (
          <View key={member.id} style={styles.row}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{member.user.name.charAt(0)}</Text>
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowName}>{member.user.name}</Text>
              <Text style={styles.rowEmail}>{member.user.email}</Text>
            </View>
            <Text style={[styles.role, roleStyleFor(member.role)]}>{ROLE_LABEL[member.role]}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Partage des comptes</Text>
      {sharedAccounts.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyBody}>Aucun compte n’est partagé pour l’instant. Allez dans Comptes sur le site pour ouvrir un accès en lecture seule.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {sharedAccounts.map((account) => {
            const viewers = account.access.filter((row) => row.role === 'VIEWER');
            return (
              <View key={account.id} style={styles.accountRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.accountName}>{account.name}</Text>
                  <Text style={styles.accountBank}>{account.bank}</Text>
                </View>
                <Text style={styles.accountShare}>{viewers.length === 1 ? '1 accès lecteur' : `${viewers.length} accès lecteurs`}</Text>
              </View>
            );
          })}
        </View>
      )}

      <Pressable accessibilityRole="button" style={styles.inviteBtn}>
        <Text style={styles.inviteBtnText}>Inviter un membre</Text>
      </Pressable>
      <Text style={styles.helpHint}>L’invitation se fait depuis le site. Les membres invités recevront un e-mail.</Text>
    </Screen>
  );
}

function roleStyleFor(role: HouseholdRole) {
  if (role === 'ADMIN') return styles.roleAdmin;
  if (role === 'MEMBER') return styles.roleMember;
  if (role === 'VIEWER') return styles.roleViewer;
  return styles.roleChild;
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.black, fontSize: 30, color: colors.ink, letterSpacing: -0.8 },
  lead: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, marginBottom: 8 },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 16,
    marginBottom: 8,
  },
  list: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    minHeight: 56,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.lilac,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  rowInfo: { flex: 1, gap: 2 },
  rowName: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  rowEmail: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  role: { fontFamily: fonts.semibold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, textTransform: 'uppercase', letterSpacing: 0.6 },
  roleAdmin: { backgroundColor: colors.lime, color: colors.ink },
  roleMember: { backgroundColor: colors.lilac, color: colors.ink },
  roleViewer: { backgroundColor: colors.apricot, color: colors.ink },
  roleChild: { backgroundColor: colors.canvas, color: colors.ink, borderWidth: 1, borderColor: colors.line },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    minHeight: 48,
  },
  accountName: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  accountBank: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  accountShare: { fontFamily: fonts.semibold, fontSize: 12, color: colors.muted },
  empty: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
  },
  emptyBody: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  inviteBtn: {
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: colors.lime,
    borderWidth: 2,
    borderColor: colors.ink,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  inviteBtnText: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  helpHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, paddingHorizontal: 4, paddingTop: 8, textAlign: 'center' },
});
