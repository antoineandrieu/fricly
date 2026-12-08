/** A consolidated balance is only as fresh as the oldest visible account. */
export const BALANCE_STALE_AFTER_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export function balanceStamp(
  accounts: Array<{ lastSyncAt?: Date | string | null }>,
  now: Date,
): { asOf: string | null; stale: boolean } {
  const times = accounts.map((account) => {
    if (!account.lastSyncAt) return null;
    const time = new Date(account.lastSyncAt).getTime();
    return Number.isNaN(time) ? null : time;
  });
  const known = times.filter((time): time is number => time !== null);
  const oldest = known.length ? Math.min(...known) : null;
  const missing = times.some((time) => time === null);
  const age = oldest === null ? null : now.getTime() - oldest;
  const stale = accounts.length > 0 && (missing || age === null || age > BALANCE_STALE_AFTER_DAYS * DAY_MS);
  return { asOf: oldest === null ? null : new Date(oldest).toISOString(), stale };
}
