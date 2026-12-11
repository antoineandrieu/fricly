'use client';

import { useState } from 'react';
import { useApi } from '@/contexts/dashboard-context';
import type { Account, HouseholdMember } from '@/types';
import { alertClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';

type Mode = 'private' | 'family' | 'members';

export function ShareDialog({ account, members, onClose, onSaved, onChanged }: {
  account: Account;
  members: HouseholdMember[];
  onClose: () => void;
  onSaved: () => void;
  onChanged: () => void;
}) {
  const api = useApi();
  const access = account.access ?? [];
  const ownerIds = new Set(access.filter((entry) => entry.role === 'OWNER').map((entry) => entry.userId));
  const candidates = members.filter((member) => !ownerIds.has(member.userId));
  const currentViewers = new Set(access.filter((entry) => entry.role === 'VIEWER').map((entry) => entry.userId));

  const initialMode: Mode = currentViewers.size === 0
    ? 'private'
    : candidates.length > 0 && candidates.every((member) => currentViewers.has(member.userId)) ? 'family' : 'members';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [selected, setSelected] = useState<Set<string>>(new Set(currentViewers));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chooseMode = (next: Mode) => {
    setMode(next);
    if (next === 'private') setSelected(new Set());
    if (next === 'family') setSelected(new Set(candidates.map((member) => member.userId)));
  };

  const toggle = (userId: string) => {
    const next = new Set(selected);
    if (next.has(userId)) next.delete(userId);
    else next.add(userId);
    setSelected(next);
  };

  const grant = async (userId: string) => {
    try {
      await api.grantAccountAccess(account.id, userId, 'VIEWER');
    } catch (err) {
      if ((err as { status?: number }).status !== 409) throw err;
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const desired = mode === 'private' ? new Set<string>() : selected;
      for (const userId of Array.from(desired)) {
        if (!currentViewers.has(userId)) await grant(userId);
      }
      for (const userId of Array.from(currentViewers)) {
        if (!desired.has(userId)) await api.revokeAccountAccess(account.id, userId);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible');
      setSaving(false);
      onChanged();
    }
  };

  const modes: { value: Mode; label: string }[] = [
    { value: 'private', label: 'Privé' },
    { value: 'family', label: 'Toute la famille' },
    { value: 'members', label: 'Membres choisis' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-label={`Partager ${account.name}`} className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6">
        <h2 className="text-lg font-semibold text-fricly-ink">Partager {account.name}</h2>
        <p className="text-sm text-fricly-ink/70">Les personnes choisies pourront consulter ce compte, sans le modifier.</p>

        <fieldset className="space-y-2">
          {modes.map((item) => (
            <label key={item.value} className="flex items-center gap-2 text-sm text-fricly-ink">
              <input type="radio" name="visibility" checked={mode === item.value} onChange={() => chooseMode(item.value)} />
              {item.label}
            </label>
          ))}
        </fieldset>

        {mode === 'members' && (
          <fieldset className="space-y-2 border-t border-fricly-ink/10 pt-3">
            {candidates.length === 0 && <p className="text-sm text-fricly-ink/70">Aucun autre membre.</p>}
            {candidates.map((member) => (
              <label key={member.userId} className="flex items-center gap-2 text-sm text-fricly-ink">
                <input type="checkbox" checked={selected.has(member.userId)} onChange={() => toggle(member.userId)} />
                {member.user.name}
              </label>
            ))}
          </fieldset>
        )}

        {error && <p role="alert" className={alertClass}>{error}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>Annuler</button>
          <button type="button" onClick={save} disabled={saving} className={primaryButtonClass}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}
