import { BALANCE_STALE_AFTER_DAYS, balanceStamp } from './balance-freshness';

const now = new Date('2026-12-08T12:00:00.000Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

describe('balanceStamp', () => {
  it('dates the balance from the oldest sync when every account is recent', () => {
    const stamp = balanceStamp(
      [{ lastSyncAt: daysAgo(1) }, { lastSyncAt: daysAgo(3) }],
      now,
    );
    expect(stamp).toEqual({ asOf: daysAgo(3), stale: false });
    expect(BALANCE_STALE_AFTER_DAYS).toBe(7);
  });

  it('keeps an old balance visible and marks it stale', () => {
    const stamp = balanceStamp([{ lastSyncAt: daysAgo(8) }], now);
    expect(stamp).toEqual({ asOf: daysAgo(8), stale: true });
  });

  it('is stale when one visible account has never been synced', () => {
    const stamp = balanceStamp([{ lastSyncAt: daysAgo(1) }, { lastSyncAt: null }], now);
    expect(stamp).toEqual({ asOf: daysAgo(1), stale: true });
  });

  it('has no date when nothing was ever synced', () => {
    expect(balanceStamp([{ lastSyncAt: null }], now)).toEqual({ asOf: null, stale: true });
  });
});
