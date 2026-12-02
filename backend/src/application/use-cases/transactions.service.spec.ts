import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AccessService } from './access.service';
import { TransactionsService } from './transactions.service';
import { buildWorld, H } from '../../test-utils/family-fixture';
import { fingerprintCsvTransaction } from './csv-import.service';

function setup() {
  const world = buildWorld();
  const access = new AccessService(world.prisma);
  const service = new TransactionsService(world.prisma, {} as any);
  const where = (userId: string) => access.accessibleAccountWhere(userId, H);
  const owner = (userId: string) => access.ownerAccountWhere(userId, H);
  return { ...world, service, where, owner };
}

const ids = (r: { transactions: any[] }) => r.transactions.map((t) => t.id).sort();

describe('TransactionsService account access', () => {
  it.each([
    ['owner', 'alice', ['tA', 'tB']],
    ['viewer', 'bob', ['tA']],
    ['unrelated member', 'carol', []],
    ['child owner', 'kid', ['tK']],
    ['guardian of a child', 'dad', ['tK']],
  ])('lists only accessible transactions for %s', async (_n, user, expected) => {
    const { service, where } = setup();
    const result = await service.list(where(user), {});
    expect(ids(result)).toEqual(expected);
    expect(result.total).toBe(expected.length);
  });

  it('denies a guardian link pointing at an adult member', async () => {
    const { service, where } = setup();
    await expect(service.getById('tE', where('dad'))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('paginates after filtering', async () => {
    const { service, where } = setup();
    const page = await service.list(where('alice'), { limit: 1, offset: 1 });
    expect(page.transactions).toHaveLength(1);
    expect(page.total).toBe(2);
  });

  it('returns 404 when filtering by a hidden account', async () => {
    const { service, where } = setup();
    await expect(service.list(where('bob'), { accountId: 'B' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 404 for hidden transaction detail but serves visible ones', async () => {
    const { service, where } = setup();
    await expect(service.getById('tB', where('bob'))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getById('tA', where('bob'))).resolves.toMatchObject({ id: 'tA' });
  });

  it('hides mutations on inaccessible transactions and leaves data untouched', async () => {
    const { service, owner, data } = setup();
    const w = owner('carol');
    await expect(service.updateCategory('tA', 'cat', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete('tA', w)).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions.map((t) => t.id)).toContain('tA');
  });

  it('viewers are strictly read-only: every transaction mutation is denied with 404', async () => {
    const { service, owner, data } = setup();
    const w = owner('bob'); // bob is VIEWER of A
    const before = JSON.stringify(data.transactions);
    await expect(service.createManual({ accountId: 'A', amount: -1, description: 'v', date: '2026-01-01' }, w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateCategory('tA', 'cat', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeTag('tA', 'tag', w)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete('tA', w)).rejects.toBeInstanceOf(NotFoundException);
    expect(JSON.stringify(data.transactions)).toBe(before);
  });

  it('lets an owner mutate and delete a manual transaction', async () => {
    const { service, owner, data } = setup();
    data.categories = [{ id: 'cat-1' }];
    await service.updateCategory('tA', 'cat-1', owner('alice'));
    expect(data.transactions.find((t) => t.id === 'tA')!.categoryId).toBe('cat-1');
    await service.delete('tA', owner('alice'));
    expect(data.transactions.find((t) => t.id === 'tA')).toBeUndefined();
  });

  it('lets a guardian mutate a CHILD-owned account but not an adult-owned one', async () => {
    const { service, owner, data } = setup();
    data.categories = [{ id: 'c' }];
    await expect(service.updateCategory('tK', 'c', owner('dad'))).resolves.toBeDefined();
    await expect(service.updateCategory('tE', 'c', owner('dad'))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects deleting a synced transaction with 400, not a 500', async () => {
    const { service, owner } = setup();
    await expect(service.delete('tK', owner('kid'))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates manual transactions only on owned accounts', async () => {
    const { service, owner, data } = setup();
    const dto = { accountId: 'B', amount: -1, description: 'x', date: '2026-01-01' };
    await expect(service.createManual(dto, owner('bob'))).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions.some((t) => t.description === 'x')).toBe(false);
    await service.createManual(dto, owner('alice'));
    expect(data.transactions.find((t) => t.description === 'x')).toMatchObject({ accountId: 'B', householdId: H });
  });
});

describe('TransactionsService category/tag household validation', () => {
  function withRefs() {
    const w = setup();
    w.data.categories = [{ id: 'cat' }];
    w.data.tags = [
      { id: 'tag1', householdId: H, name: 'a' },
      { id: 'tag-other', householdId: 'household-2', name: 'b' },
    ];
    return w;
  }
  const input = (extra: any) => ({ accountId: 'A', amount: 1, description: 'd', date: '2026-01-01', ...extra });

  it('createManual accepts a known category and same-household tags', async () => {
    const { service, owner } = withRefs();
    await expect(service.createManual(input({ categoryId: 'cat', tagIds: ['tag1'] }), owner('alice'))).resolves.toBeDefined();
  });

  it('createManual 404s on unknown category or foreign/unknown tags and creates nothing', async () => {
    const { service, owner, data } = withRefs();
    const n = data.transactions.length;
    await expect(service.createManual(input({ categoryId: 'nope' }), owner('alice'))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.createManual(input({ tagIds: ['tag-other'] }), owner('alice'))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.createManual(input({ tagIds: ['tag1', 'missing'] }), owner('alice'))).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions).toHaveLength(n);
  });

  it('updateCategory and addTag 404 on invalid refs and mutate nothing', async () => {
    const { service, owner, data } = withRefs();
    await expect(service.updateCategory('tA', 'nope', owner('alice'))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addTag('tA', 'tag-other', owner('alice'))).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions.find((t) => t.id === 'tA')!.tags ?? []).toEqual([]);
    await expect(service.updateCategory('tA', null, owner('alice'))).resolves.toBeDefined();
    await expect(service.updateCategory('tA', 'cat', owner('alice'))).resolves.toBeDefined();
    await expect(service.addTag('tA', 'tag1', owner('alice'))).resolves.toBeDefined();
  });
});


describe('TransactionsService CSV import', () => {
  const CSV = 'Date;Description;Amount\n31/01/2026;Coffee;-4,50\n31/01/2026;Coffee;-4,50\n01/02/2026;Salary;1 500,00\n';
  const GOOD = [
    { rowNumber: 2, date: '2026-01-31', description: 'Coffee', amountCents: -450, occurrence: 0 },
    { rowNumber: 3, date: '2026-01-31', description: 'Coffee', amountCents: -450, occurrence: 1 },
    { rowNumber: 4, date: '2026-02-01', description: 'Salary', amountCents: 150000, occurrence: 0 },
  ];
  const imported = (data: any) => data.transactions.filter((t: any) => t.accountId === 'A' && /^[0-9a-f]{64}$/.test(t.externalId ?? ''));

  describe('confirm', () => {
    it('creates manual, uncategorised, tagless transactions with a deterministic externalId', async () => {
      const { service, owner, data } = setup();
      const result = await service.confirmCsvImport('A', GOOD, owner('alice'));

      expect(result).toEqual({ imported: 3, skippedDuplicates: 0, errors: [] });
      const rows = imported(data);
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(row).toMatchObject({ householdId: H, isManual: true });
        expect(row.categoryId).toBeUndefined();
        expect(row.rawData).toBeUndefined();
        expect(row.tags ?? []).toEqual([]);
      }
      expect(rows.find((r: any) => r.description === 'Salary')).toMatchObject({ amount: 1500, externalId: fingerprintCsvTransaction('A', GOOD[2]) });
      expect(rows.filter((r: any) => r.description === 'Coffee').map((r: any) => r.externalId).sort())
        .toEqual([fingerprintCsvTransaction('A', GOOD[0]), fingerprintCsvTransaction('A', GOOD[1], 1)].sort());
    });

    it('stores imported transactions in the currency of the target account', async () => {
      const { service, owner, data } = setup();
      data.accounts.find((a: any) => a.id === 'A').currency = 'USD';
      await service.confirmCsvImport('A', [GOOD[0]], owner('alice'));

      expect(imported(data)[0].currency).toBe('USD');
    });

    it('writes large imports in several batches inside one atomic transaction', async () => {
      const { service, owner, data, prisma } = setup();
      const batches: number[] = [];
      const original = prisma.transaction.createMany;
      prisma.transaction.createMany = (args: any) => { batches.push(args.data.length); return original(args); };
      const spy = jest.spyOn(prisma, '$transaction');
      const rows = Array.from({ length: 2500 }, (_, i) => ({ rowNumber: i + 2, date: '2026-01-31', description: `Row ${i}`, amountCents: -(i + 1), occurrence: 0 }));

      await expect(service.confirmCsvImport('A', rows, owner('alice'))).resolves.toMatchObject({ imported: 2500, skippedDuplicates: 0 });

      expect(spy).toHaveBeenCalledTimes(1);
      expect(Array.isArray(spy.mock.calls[0][0])).toBe(true);
      expect(batches.length).toBeGreaterThan(1);
      expect(batches.reduce((a, b) => a + b, 0)).toBe(2500);
      expect(imported(data)).toHaveLength(2500);
    });

    it('keeps two genuinely identical lines of one file, but a re-import creates nothing', async () => {
      const { service, owner, data } = setup();
      await service.confirmCsvImport('A', GOOD, owner('alice'));
      const second = await service.confirmCsvImport('A', GOOD, owner('alice'));

      expect(second).toEqual({ imported: 0, skippedDuplicates: 3, errors: [] });
      expect(imported(data)).toHaveLength(3);
    });

    it('skips an identical fingerprint repeated inside one request', async () => {
      const { service, owner, data } = setup();
      const dup = [GOOD[0], { ...GOOD[0], rowNumber: 9 }];

      await expect(service.confirmCsvImport('A', dup, owner('alice'))).resolves.toMatchObject({ imported: 1, skippedDuplicates: 1 });
      expect(imported(data)).toHaveLength(1);
    });

    it('two concurrent confirmations create each fingerprint exactly once', async () => {
      const { service, owner, data } = setup();
      const results = await Promise.all([
        service.confirmCsvImport('A', GOOD, owner('alice')),
        service.confirmCsvImport('A', GOOD, owner('alice')),
      ]);

      expect(imported(data)).toHaveLength(3);
      expect(results.reduce((n, r) => n + r.imported, 0)).toBe(3);
      expect(results.reduce((n, r) => n + r.skippedDuplicates, 0)).toBe(3);
    });

    it.each([
      ['impossible calendar date', { date: '2026-02-31' }],
      ['non-canonical date', { date: '31/01/2026' }],
      ['blank description', { description: '   ' }],
      ['over-long description', { description: 'x'.repeat(501) }],
      ['fractional cents', { amountCents: 1.5 }],
      ['unsafe cents', { amountCents: Number.MAX_SAFE_INTEGER + 2 }],
      ['negative occurrence', { occurrence: -1 }],
      ['duplicated row number', { rowNumber: 2 }],
    ])('rejects the whole request and writes nothing for %s', async (_n, patch) => {
      const { service, owner, data } = setup();
      const before = data.transactions.length;
      const rows = [GOOD[0], { ...GOOD[2], ...patch }];

      await expect(service.confirmCsvImport('A', rows as any, owner('alice'))).rejects.toBeInstanceOf(BadRequestException);
      expect(data.transactions).toHaveLength(before);
    });

    it('rejects an empty selection and an oversized one', async () => {
      const { service, owner } = setup();
      await expect(service.confirmCsvImport('A', [], owner('alice'))).rejects.toBeInstanceOf(BadRequestException);
      const huge = Array.from({ length: 10_001 }, (_, i) => ({ rowNumber: i + 2, date: '2026-01-01', description: `d${i}`, amountCents: 1, occurrence: 0 }));
      await expect(service.confirmCsvImport('A', huge, owner('alice'))).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each([
      ['owner of the account', 'alice', 'A', true],
      ['child owner', 'kid', 'K', true],
      ['guardian of a child owner', 'dad', 'K', true],
      ['guardian link to an adult', 'dad', 'E', false],
      ['viewer', 'bob', 'A', false],
      ['unrelated member', 'carol', 'A', false],
      ['owner of another account', 'alice', 'K', false],
    ])('%s -> %s on %s is allowed=%s, otherwise 404 and nothing written', async (_n, user, account, allowed) => {
      const { service, owner, data } = setup();
      const before = data.transactions.length;
      const attempt = service.confirmCsvImport(account, [GOOD[0]], owner(user));

      if (allowed) {
        await expect(attempt).resolves.toMatchObject({ imported: 1 });
      } else {
        await expect(attempt).rejects.toBeInstanceOf(NotFoundException);
        expect(data.transactions).toHaveLength(before);
      }
    });
  });

  describe('preview', () => {
    it('returns normalized rows with duplicate flags and per-file occurrence numbers', async () => {
      const { service, owner } = setup();
      const preview = await service.previewCsvImport('A', Buffer.from(CSV), undefined, owner('alice'));

      expect(preview.rows.map((r) => [r.status, r.duplicate, r.occurrence])).toEqual([
        ['valid', false, 0], ['valid', false, 1], ['valid', false, 0],
      ]);
    });

    it('flags rows that already exist on the account and writes nothing', async () => {
      const { service, owner, data } = setup();
      await service.confirmCsvImport('A', GOOD, owner('alice'));
      const before = data.transactions.length;
      const preview = await service.previewCsvImport('A', Buffer.from(CSV), undefined, owner('alice'));

      expect(preview.rows.every((r) => r.duplicate)).toBe(true);
      expect(data.transactions).toHaveLength(before);
    });

    it('does not mark duplicates against a different account', async () => {
      const { service, owner } = setup();
      await service.confirmCsvImport('A', GOOD, owner('alice'));
      const preview = await service.previewCsvImport('B', Buffer.from(CSV), undefined, owner('alice'));

      expect(preview.rows.some((r) => r.duplicate)).toBe(false);
    });

    it.each([
      ['viewer', 'bob', 'A'], ['unrelated member', 'carol', 'A'], ['guardian link to adult', 'dad', 'E'],
    ])('%s gets 404 before the file is even parsed', async (_n, user, account) => {
      const { service, owner } = setup();
      await expect(service.previewCsvImport(account, Buffer.alloc(0), undefined, owner(user))).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
