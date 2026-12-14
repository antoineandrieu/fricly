const KEY = 'fricly.celebrated';

function read(store: Pick<Storage, 'getItem'>): string[] {
  try {
    const value = JSON.parse(store.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** Returns true once per achievement id; false on every later call, even after a reload. */
export function claimCelebration(id: string, store: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  const seen = read(store);
  if (seen.includes(id)) return false;
  try { store.setItem(KEY, JSON.stringify([...seen, id].slice(-50))); } catch { /* storage unavailable: still celebrate once this session */ }
  return true;
}
