import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Mark } from '@/components/mark';
import { Screen } from '@/components/screen';
import { colors, fonts } from '@/theme';

const facts = ['Open source', 'Auto-hébergé', 'Démo sans compte', 'Interface en français'];

export default function HomeScreen() {
  return (
    <Screen>
      <View style={styles.brand}>
        <Mark />
        <Text style={styles.wordmark}>Fricly</Text>
      </View>
      <Text style={styles.kicker}>Finances personnelles et familiales</Text>
      <Text style={styles.title}>Les finances de la famille, sans prise de tête.</Text>
      <Text style={styles.lead}>Comptes, budgets et dépenses du mois dans une seule vue, lisible par toute la maison.</Text>
      <Link href="/demo" asChild>
        <Pressable accessibilityRole="button" style={styles.primary}>
          <Text style={styles.primaryText}>Essayer la démo</Text>
        </Pressable>
      </Link>
      <Link href="/login" asChild>
        <Pressable accessibilityRole="button" style={styles.secondary}>
          <Text style={styles.secondaryText}>Se connecter</Text>
        </Pressable>
      </Link>
      <Text style={styles.note}>La démo utilise des données fictives. Aucun compte requis.</Text>
      <View style={styles.facts}>
        {facts.map((fact) => (
          <Text key={fact} style={styles.fact}>{fact}</Text>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  wordmark: { fontFamily: fonts.black, fontSize: 28, color: colors.ink, letterSpacing: -0.5 },
  kicker: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.muted },
  title: { fontFamily: fonts.black, fontSize: 40, lineHeight: 44, letterSpacing: -1.2, color: colors.ink },
  lead: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 26, color: colors.muted },
  primary: { minHeight: 52, borderRadius: 999, backgroundColor: colors.lime, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  secondary: { minHeight: 52, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(35,27,44,0.3)', alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  note: { fontFamily: fonts.regular, color: colors.muted },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { fontFamily: fonts.semibold, color: colors.ink, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, overflow: 'hidden' },
});
