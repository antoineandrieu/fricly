'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Loader2, Mail, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useHousehold } from '@/contexts/household-context';
import type { ChildGuardianLink, HouseholdInvite, HouseholdMember, HouseholdRole, InvitableRole } from '@/types';

const ROLE_LABELS: Record<HouseholdRole, string> = {
  ADMIN: 'Admin',
  MEMBER: 'Membre',
  VIEWER: 'Lecteur',
  CHILD: 'Enfant',
};

type Notice = { kind: 'link'; link: string; email: string } | { kind: 'added'; name: string } | { kind: 'error'; message: string };

export default function FamilyPage() {
  const { user } = useAuth();
  const { activeHouseholdId, loading: householdLoading } = useHousehold();
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [guardians, setGuardians] = useState<ChildGuardianLink[]>([]);
  const [invites, setInvites] = useState<HouseholdInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InvitableRole>('MEMBER');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [guardianChoice, setGuardianChoice] = useState<Record<string, string>>({});

  const isAdmin = members.some((member) => member.userId === user?.id && member.role === 'ADMIN');

  const load = useCallback(async (householdId: string) => {
    try {
      const [memberData, guardianData] = await Promise.all([
        api.getHouseholdMembers(householdId),
        api.getHouseholdGuardians(householdId),
      ]);
      setMembers(memberData);
      setGuardians(guardianData);
      const admin = memberData.some((member) => member.userId === user?.id && member.role === 'ADMIN');
      setInvites(admin ? await api.getHouseholdInvites(householdId) : []);
    } catch (err) {
      setNotice({ kind: 'error', message: err instanceof Error ? err.message : 'Chargement impossible' });
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    setNotice(null);
    if (activeHouseholdId) {
      setLoading(true);
      load(activeHouseholdId);
    } else if (!householdLoading) {
      setLoading(false);
    }
  }, [activeHouseholdId, householdLoading, load]);

  const run = async (action: () => Promise<unknown>) => {
    if (!activeHouseholdId) return;
    try {
      await action();
      await load(activeHouseholdId);
    } catch (err) {
      setNotice({ kind: 'error', message: err instanceof Error ? err.message : 'Action impossible' });
    }
  };

  const handleInvite = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeHouseholdId || !email.trim()) return;
    try {
      const result = await api.createHouseholdInvite(activeHouseholdId, { email: email.trim(), role });
      if ('token' in result) {
        setNotice({ kind: 'link', email: result.email, link: `${window.location.origin}/invite/${result.token}` });
      } else {
        setNotice({ kind: 'added', name: result.user.name });
      }
      setEmail('');
      await load(activeHouseholdId);
    } catch (err) {
      setNotice({ kind: 'error', message: err instanceof Error ? err.message : 'Invitation impossible' });
    }
  };

  const nameOf = (userId: string) => members.find((member) => member.userId === userId)?.user.name ?? userId;
  const adminMembers = members.filter((member) => member.role === 'ADMIN');

  if (loading || householdLoading) {
    return <div className="flex items-center justify-center h-64"><Loader2 className="w-8 h-8 animate-spin text-fricly-ink" /></div>;
  }

  if (!activeHouseholdId) {
    return <p className="text-fricly-ink/70">Aucune famille sélectionnée.</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fricly-ink">Famille</h1>
        <p className="text-fricly-ink/70">Membres, tuteurs et invitations</p>
      </div>

      {notice?.kind === 'error' && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{notice.message}</p>}

      <section className="bg-white rounded-3xl border border-fricly-ink/10 p-6">
        <h2 className="font-semibold text-fricly-ink mb-4">Membres</h2>
        <ul className="divide-y divide-fricly-ink/10">
          {members.map((member) => {
            const childGuardians = guardians.filter((link) => link.childUserId === member.userId);
            const candidates = adminMembers.filter((admin) => !childGuardians.some((link) => link.guardianUserId === admin.userId));
            return (
              <li key={member.id} className="py-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-fricly-ink">{member.user.name}</span>
                  <span className="rounded-full bg-fricly-lilac px-2 py-0.5 text-xs text-fricly-ink">{ROLE_LABELS[member.role]}</span>
                </div>
                {member.role === 'CHILD' && (
                  <div className="pl-4 space-y-2 text-sm text-fricly-ink/80">
                    {childGuardians.length === 0 && <p>Aucun tuteur</p>}
                    {childGuardians.map((link) => (
                      <p key={link.guardianUserId} className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" />
                        <span>Tuteur : {nameOf(link.guardianUserId)}</span>
                        {isAdmin && (
                          <button
                            aria-label={`Retirer ${nameOf(link.guardianUserId)} comme tuteur`}
                            onClick={() => run(() => api.removeChildGuardian(activeHouseholdId, member.userId, link.guardianUserId))}
                            className="text-fricly-ink/60 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </p>
                    ))}
                    {isAdmin && candidates.length > 0 && (
                      <div className="flex gap-2">
                        <select
                          aria-label={`Ajouter un tuteur pour ${member.user.name}`}
                          value={guardianChoice[member.userId] ?? ''}
                          onChange={(event) => setGuardianChoice({ ...guardianChoice, [member.userId]: event.target.value })}
                          className="rounded-xl border border-fricly-ink/15 px-2 py-1"
                        >
                          <option value="">Choisir un admin</option>
                          {candidates.map((admin) => <option key={admin.userId} value={admin.userId}>{admin.user.name}</option>)}
                        </select>
                        <button
                          disabled={!guardianChoice[member.userId]}
                          onClick={() => run(() => api.setChildGuardian(activeHouseholdId, member.userId, guardianChoice[member.userId]))}
                          className="rounded-xl bg-fricly-ink px-3 py-1 text-white disabled:opacity-50"
                        >
                          Ajouter le tuteur
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {isAdmin && (
        <section className="bg-white rounded-3xl border border-fricly-ink/10 p-6 space-y-4">
          <h2 className="font-semibold text-fricly-ink">Inviter un proche</h2>
          <form onSubmit={handleInvite} className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-fricly-ink">
              E-mail
              <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 block rounded-xl border border-fricly-ink/15 px-3 py-2" />
            </label>
            <label className="text-sm text-fricly-ink">
              Rôle
              <select value={role} onChange={(event) => setRole(event.target.value as InvitableRole)} className="mt-1 block rounded-xl border border-fricly-ink/15 px-3 py-2">
                <option value="MEMBER">Membre</option>
                <option value="CHILD">Compte enfant</option>
              </select>
            </label>
            <button type="submit" className="flex items-center gap-2 rounded-xl bg-fricly-ink px-4 py-2 text-white hover:bg-fricly-ink/90">
              <UserPlus className="w-4 h-4" />
              Inviter
            </button>
          </form>

          {notice?.kind === 'added' && <p className="text-sm text-green-700">{notice.name} a été ajouté à la famille.</p>}
          {notice?.kind === 'link' && (
            <div className="rounded-xl bg-fricly-lilac p-3 text-sm text-fricly-ink space-y-2">
              <p>Invitation pour {notice.email}. Copiez ce lien maintenant : il ne sera plus affiché.</p>
              <input readOnly aria-label="Lien d'invitation" value={notice.link} onFocus={(event) => event.currentTarget.select()} className="w-full rounded border border-fricly-ink/15 bg-white px-2 py-1 font-mono text-xs" />
            </div>
          )}

          <h3 className="font-medium text-fricly-ink pt-2">Invitations en attente</h3>
          {invites.length === 0 ? (
            <p className="text-sm text-fricly-ink/70">Aucune invitation en attente.</p>
          ) : (
            <ul className="divide-y divide-fricly-ink/10">
              {invites.map((invite) => (
                <li key={invite.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="flex items-center gap-2"><Mail className="w-4 h-4 text-fricly-ink/60" /><span>{invite.email}</span> <span className="text-fricly-ink/70">({ROLE_LABELS[invite.role]})</span></span>
                  <button onClick={() => run(() => api.revokeHouseholdInvite(activeHouseholdId, invite.id))} className="text-red-600 hover:underline">Révoquer</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
