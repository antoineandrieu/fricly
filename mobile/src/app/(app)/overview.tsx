import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';

import { DashboardView } from '@/components/dashboard-view';
import { Screen } from '@/components/screen';
import { ApiError, clearToken, getDashboard, getHouseholds, readToken } from '@/lib/api';
import { currentPeriod, formatMonth, shiftPeriod } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { DashboardSnapshot } from '@/types';

export default function OverviewScreen() {
  const router = useRouter();
  const maxPeriod = currentPeriod();
  const [period, setPeriod] = useState(maxPeriod);
  const householdId = useRef<string | null>(null);
  const latestRequest = useRef(0);
  const [householdName, setHouseholdName] = useState('');
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (month: string) => {
    const request = ++latestRequest.current;
    setLoading(true);
    setError('');
    try {
      const token = await readToken();
      if (request !== latestRequest.current) return;
      if (!token) {
        router.replace('/login');
        return;
      }
      let active = householdId.current;
      if (!active) {
        const households = await getHouseholds();
        if (request !== latestRequest.current) return;
        if (households.length === 0) {
          setError('Ce compte n’a pas encore de maison. Créez-la sur le site, puis revenez ici.');
          setSnapshot(null);
          return;
        }
        active = households[0].id;
        householdId.current = active;
        setHouseholdName(households[0].name);
      }
      const next = await getDashboard(month, active);
      if (request === latestRequest.current) setSnapshot(next);
    } catch (caught) {
      if (request !== latestRequest.current) return;
      setError(caught instanceof ApiError ? caught.message : 'Impossible de charger la vue d’ensemble.');
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [router]);

  useFocusEffect(useCallback(() => {
    void load(period);
    return () => { ++latestRequest.current; };
  }, [load, period]));

  async function signOut() {
    await clearToken();
    router.replace('/');
  }

  return (
    <Screen>
      <View style={styles.headRow}>
        <View style={styles.headLeft}>
          <Text style={styles.house}>{householdName || 'Maison'}</Text>
          <Text style={styles.headMeta}>Solde et activité</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={signOut} style={styles.signOut}>
          <Text style={styles.signOutText}>Se déconnecter</Text>
        </Pressable>
      </View>

      {loading && !snapshot ? (
        <Text style={styles.loading}>Chargement du foyer…</Text>
      ) : null}
      {loading && snapshot && period !== snapshot.period ? (
        <Text accessibilityLiveRegion="polite" style={styles.loading}>
          Chargement de {formatMonth(period)}… Les données de {formatMonth(snapshot.period)} restent affichées.
        </Text>
      ) : null}

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load(period)} style={styles.retry}>
            <Text style={styles.retryText}>Réessayer</Text>
          </Pressable>
        </View>
      ) : null}

      {snapshot ? (
        <>
          <DashboardView
            snapshot={snapshot}
            onPrevious={() => setPeriod((value) => shiftPeriod(value, -1))}
            onNext={() => setPeriod((value) => shiftPeriod(value, 1))}
            nextDisabled={period >= maxPeriod}
          />
          <View style={styles.shortcuts}>
            <Link href="/transactions" asChild>
              <Pressable accessibilityRole="link" style={styles.shortcut}>
                <Text style={styles.shortcutTitle}>Voir les opérations</Text>
                <Text style={styles.shortcutMeta}>Filtrer, ouvrir une écriture</Text>
              </Pressable>
            </Link>
            <Link href="/budgets" asChild>
              <Pressable accessibilityRole="link" style={styles.shortcut}>
                <Text style={styles.shortcutTitle}>Voir les budgets</Text>
                <Text style={styles.shortcutMeta}>État par catégorie</Text>
              </Pressable>
            </Link>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  headLeft: { gap: 4, flex: 1 },
  house: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.muted },
  headMeta: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  signOut: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
  },
  signOutText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  loading: { fontFamily: fonts.regular, color: colors.muted, paddingVertical: 12 },
  errorBox: {
    backgroundColor: colors.apricot,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  errorText: { fontFamily: fonts.semibold, color: colors.ink },
  retry: {
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: colors.lime,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { fontFamily: fonts.bold, color: colors.ink },
  shortcuts: { gap: 10, marginTop: 8 },
  shortcut: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 4,
  },
  shortcutTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  shortcutMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
});
