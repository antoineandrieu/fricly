import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Screen } from '@/components/screen';
import { ApiError, login } from '@/lib/api';
import { colors, fonts } from '@/theme';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit() {
    setError('');
    setPending(true);
    try {
      await login(email.trim(), password);
      router.replace('/overview');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Connexion impossible.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>Retour</Text>
      </Pressable>
      <Text style={styles.title}>Connexion</Text>
      <Text style={styles.lead}>Le même e-mail et le même mot de passe que sur le site.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.label}>E-mail</Text>
      <TextInput
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />
      <Text style={styles.label}>Mot de passe</Text>
      <TextInput
        secureTextEntry
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />
      <Pressable accessibilityRole="button" disabled={pending} onPress={submit} style={styles.primary}>
        {pending ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.primaryText}>Se connecter</Text>}
      </Pressable>
      <View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/demo')}>
          <Text style={styles.link}>Essayer la démo sans compte</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 8 },
  backText: { fontFamily: fonts.semibold, color: colors.ink },
  title: { fontFamily: fonts.black, fontSize: 36, color: colors.ink, letterSpacing: -1 },
  lead: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, color: colors.muted },
  label: { fontFamily: fonts.semibold, color: colors.ink },
  input: { minHeight: 48, borderWidth: 1, borderColor: 'rgba(35,27,44,0.3)', borderRadius: 14, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16, color: colors.ink, backgroundColor: colors.white },
  error: { fontFamily: fonts.semibold, color: colors.ink, backgroundColor: colors.apricot, borderRadius: 12, padding: 12 },
  primary: { minHeight: 52, borderRadius: 999, backgroundColor: colors.lime, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  link: { fontFamily: fonts.semibold, color: colors.ink, textDecorationLine: 'underline', minHeight: 44 },
});
