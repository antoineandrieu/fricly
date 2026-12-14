import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen } from '@/components/screen';
import { SavingsCelebration } from '@/components/savings-celebration';
import { WalletMascot } from '@/components/wallet-mascot';
import { ApiError, getHouseholds, getSavings, saveSavingsGoal } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { colors, fonts } from '@/theme';
import type { SavingsSnapshot } from '@/types';

export default function SavingsScreen() {
  const [data, setData] = useState<SavingsSnapshot | null>(null);
  const [name, setName] = useState('Épargne');
  const [target, setTarget] = useState('');
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const householdId = useRef<string | null>(null);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const current = ++generation.current;
    try {
      const household = householdId.current ?? (await getHouseholds())[0]?.id;
      if (!household) throw new Error('Aucune maison disponible.');
      householdId.current = household;
      const next = await getSavings(household);
      if (current !== generation.current) return;
      setData(next);
      setName(next.goal?.name ?? 'Épargne');
      setTarget(next.goal ? String(next.goal.targetAmount) : '');
      setEditing(!next.goal);
      setError('');
    } catch (caught) {
      if (current === generation.current) setError(caught instanceof ApiError || caught instanceof Error ? caught.message : 'Impossible de charger l’épargne.');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++generation.current; };
  }, [load]));

  async function save() {
    const amount = Number(target.replace(',', '.'));
    if (pending || !householdId.current || !name.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError('Indiquez un nom et un objectif supérieur à zéro.');
      return;
    }
    setPending(true);
    setNotice('Enregistrement de l’objectif…');
    setError('');
    try {
      await saveSavingsGoal(householdId.current, { name: name.trim(), targetAmount: amount });
      await load();
      setEditing(false);
      setNotice('Objectif enregistré.');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'L’objectif n’a pas pu être enregistré. Réessayez.');
      setNotice('');
    } finally {
      setPending(false);
    }
  }

  const goal = data?.goal;
  const progress = goal ? Math.min(100, Math.max(0, Math.round(data!.saved / goal.targetAmount * 100))) : 0;
  return (
    <Screen>
      <Text style={styles.title}>Épargne</Text>
      <Text style={styles.muted}>Un objectif, et les virements qui y vont</Text>
      {goal && !editing ? <SavingsCelebration achievementId={data?.achievement?.id} goalName={goal.name} /> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{notice}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!data && !error ? <Text style={styles.muted}>Chargement de l’épargne…</Text> : null}
      {data && (editing || !goal) ? (
        <View style={styles.card}>
          <Text style={styles.heading}>{goal ? 'Modifier l’objectif' : 'Créer un objectif'}</Text>
          <Text style={styles.muted}>Nom</Text>
          <TextInput accessibilityLabel="Nom" value={name} onChangeText={setName} style={styles.input} />
          <Text style={styles.muted}>Objectif</Text>
          <TextInput accessibilityLabel="Objectif" value={target} onChangeText={setTarget} keyboardType="decimal-pad" style={styles.input} />
          <Pressable accessibilityRole="button" disabled={pending} onPress={() => void save()} style={({ pressed }) => [styles.button, pressed && styles.pressed, pending && styles.disabled]}>
            <Text style={styles.buttonText}>Enregistrer</Text>
          </Pressable>
          {goal ? <Pressable accessibilityRole="button" disabled={pending} onPress={() => setEditing(false)} style={styles.cancel}><Text>Annuler</Text></Pressable> : null}
        </View>
      ) : null}
      {goal && !editing ? (
        <View style={styles.card}>
          <WalletMascot width={82} height={70} />
          <Text style={styles.heading}>{goal.name}</Text>
          <Text>{formatMoney(data!.saved, 'EUR')} mis de côté sur {formatMoney(goal.targetAmount, 'EUR')}</Text>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }} style={styles.track}><View style={[styles.fill, { width: `${progress}%` }]} /></View>
          <Text>{progress} %</Text>
          {progress === 100 ? <Text style={styles.heading}>Objectif atteint</Text> : null}
          <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.cancel}><Text>Modifier l’objectif</Text></Pressable>
        </View>
      ) : null}
      {data ? (
        <View style={styles.card}>
          <Text style={styles.heading}>Virements détectés</Text>
          {data.transfers.length === 0 ? <Text style={styles.muted}>Aucun virement vers un livret ou un compte épargne.</Text> : data.transfers.map((transfer) => (
            <View key={transfer.id} style={styles.transfer}>
              <Text style={styles.heading}>{transfer.merchantName || transfer.description || 'Virement'}</Text>
              <Text>{transfer.direction === 'in' ? '+' : '−'}{formatMoney(transfer.amount, 'EUR')}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.black, color: colors.ink, fontSize: 30 },
  heading: { fontFamily: fonts.bold, color: colors.ink, fontSize: 17 },
  muted: { fontFamily: fonts.regular, color: colors.muted },
  error: { fontFamily: fonts.semibold, color: colors.ink, backgroundColor: colors.apricot, padding: 12, borderRadius: 12 },
  card: { backgroundColor: 'white', borderRadius: 22, padding: 18, gap: 12 },
  input: { borderWidth: 1, borderColor: colors.line, color: colors.ink, borderRadius: 12, minHeight: 44, paddingHorizontal: 12 },
  button: { backgroundColor: colors.lime, borderRadius: 999, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  buttonText: { fontFamily: fonts.semibold, color: colors.ink },
  pressed: { backgroundColor: colors.lilac },
  disabled: { opacity: 0.5 },
  cancel: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  track: { height: 12, borderRadius: 999, backgroundColor: colors.lilac, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.apricot, borderRadius: 999 },
  transfer: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderColor: colors.line, paddingTop: 12 },
});
