import * as SecureStore from 'expo-secure-store';

const KEY = 'fricly.celebrated';

async function read(): Promise<string[]> {
  try {
    const value = JSON.parse((await SecureStore.getItemAsync(KEY)) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** Resolves true once per achievement id, including after the app restarts. */
export async function claimCelebration(id: string): Promise<boolean> {
  const seen = await read();
  if (seen.includes(id)) return false;
  try { await SecureStore.setItemAsync(KEY, JSON.stringify([...seen, id].slice(-50))); } catch { /* still celebrate this session */ }
  return true;
}
