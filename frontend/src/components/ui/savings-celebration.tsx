'use client';

import { useEffect, useRef, useState } from 'react';
import { WalletMascot } from '@/components/ui/wallet-mascot';
import { claimCelebration } from '@/lib/celebration-receipt';

/** Plays the mascot once per confirmed achievement. The text stays visible when motion is reduced. */
export function SavingsCelebration({ achievementId, goalName }: { achievementId: string | null | undefined; goalName: string }) {
  const [active, setActive] = useState(false);
  const claimed = useRef<string | null>(null);

  useEffect(() => {
    if (!achievementId || claimed.current === achievementId) return;
    claimed.current = achievementId;
    if (!claimCelebration(achievementId, window.localStorage)) return;
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), 2400);
    return () => window.clearTimeout(timer);
  }, [achievementId]);

  return (
    <div role="status" aria-live="polite" className={active ? 'savings-celebration relative flex items-center gap-3 rounded-2xl bg-fricly-lilac p-4' : 'sr-only'}>
      {active ? (
        <>
          <span aria-hidden="true" className="savings-celebration-spark absolute -right-1 -top-1 h-4 w-4 rounded-full bg-fricly-lime" />
          <WalletMascot className="savings-celebration-mascot h-16 w-20" />
          <p className="font-semibold text-fricly-ink">Objectif atteint : {goalName} !</p>
        </>
      ) : null}
    </div>
  );
}
