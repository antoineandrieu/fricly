import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';

import { DashboardView } from '@/components/dashboard-view';
import { Screen } from '@/components/screen';
import { buildDemoSnapshot } from '@/lib/demo';
import { currentPeriod, shiftPeriod } from '@/lib/format';
import { colors, fonts } from '@/theme';

export default function DemoScreen() {
  const router = useRouter();
  const maxPeriod = currentPeriod();
  const [period, setPeriod] = useState(maxPeriod);
  const snapshot = buildDemoSnapshot(period);

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>Retour</Text>
      </Pressable>
      <ViewBanner />
      <DashboardView
        snapshot={snapshot}
        onPrevious={() => setPeriod((value) => shiftPeriod(value, -1))}
        onNext={() => setPeriod((value) => shiftPeriod(value, 1))}
        nextDisabled={period >= maxPeriod}
      />
    </Screen>
  );
}

function ViewBanner() {
  return <Text style={styles.banner}>Mode démo : données fictives, rien n’est enregistré.</Text>;
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backText: { fontFamily: fonts.semibold, color: colors.ink },
  banner: {
    fontFamily: fonts.semibold,
    color: colors.ink,
    backgroundColor: 'rgba(247, 181, 143, 0.45)',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.ink,
    borderRadius: 16,
    padding: 14,
  },
});
