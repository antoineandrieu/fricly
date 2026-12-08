import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { DashboardView } from '@/components/dashboard-view';
import { Screen } from '@/components/screen';
import { ApiError, clearToken, getDashboard, getHouseholds, readToken } from '@/lib/api';
import { currentPeriod, shiftPeriod } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { DashboardSnapshot } from '@/types';

export default function OverviewScreen() {
  const router = useRouter();
  const maxPeriod = currentPeriod();
  const [period, setPeriod] = useState(maxPeriod);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [householdName, setHouseholdName] = useState('');
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (month: string, knownHousehold?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const token = await readToken();
      if (!token) {
        router.replace('/login');
        return;
      }
      const household = knownHousehold ?? householdId;
      let active = household;
      if (!active) {
        const households = await getHouseholds();
        if (households.length === 0) {
          setError('Ce compte n’a pas encore de maison. Créez-la sur le site, puis revenez ici.');
          setSnapshot(null);
          return;
        }
        active = households[0].id;
        setHouseholdId(active);
        setHouseholdName(households[0].name);
      }
      setSnapshot(await getDashboard(month, active));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Impossible de charger la vue d’ensemble.');
    } finally {
      setLoading(false);
    }
  }, [householdId, router]);

  useFocusEffect(useCallback(() => {
    void load(period);
  }, [load, period]));

  async function signOut() {
    await clearToken();
    router.replace('/');
  }

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={signOut} style={styles.back}>
        <Text style={styles.backText}>Se déconnecter</Text>
      </Pressable>
      <Text style={styles.kicker}>{householdName || 'Maison'}</Text>
      {loading && !snapshot ? <Text style={styles.loading}>Chargement : vue d’ensemble</Text> : null}
      {error ? (
        <>
          <Text style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load(period)} style={styles.retry}>
            <Text style={styles.retryText}>Réessayer</Text>
          </Pressable>
        </>
      ) : null}
      {snapshot ? (
        <DashboardView
          snapshot={snapshot}
          onPrevious={() => setPeriod((value) => shiftPeriod(value, -1))}
          onNext={() => setPeriod((value) => shiftPeriod(value, 1))}
          nextDisabled={period >= maxPeriod}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 8 },
  backText: { fontFamily: fonts.semibold, color: colors.ink },
  kicker: { fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase', letterSpacing: 1 },
  loading: { fontFamily: fonts.regular, color: colors.muted },
  error: { fontFamily: fonts.semibold, color: colors.ink, backgroundColor: colors.apricot, borderRadius: 12, padding: 12 },
  retry: { minHeight: 44, borderRadius: 999, backgroundColor: colors.lime, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  retryText: { fontFamily: fonts.bold, color: colors.ink },
});
