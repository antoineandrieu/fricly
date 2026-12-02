import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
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
          setError('Aucun foyer sur ce compte.');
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
      <Text style={styles.kicker}>{householdName || 'Foyer'}</Text>
      {loading && !snapshot ? <ActivityIndicator color={colors.ink} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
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
  error: { fontFamily: fonts.semibold, color: '#8C2F2F', backgroundColor: '#FDECEC', borderRadius: 12, padding: 12 },
});
