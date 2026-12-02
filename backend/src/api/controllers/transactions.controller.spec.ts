import 'reflect-metadata';
import { BadRequestException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { TransactionsService } from '../../application/use-cases/transactions.service';
import { buildWorld, H } from '../../test-utils/family-fixture';
import { ConfirmCsvImportDto, PreviewCsvImportDto, TransactionsController } from './transactions.controller';

const as = (userId: string) => ({ user: { userId } });
const csvFile = (content = 'Date;Description;Amount\n2026-01-31;Coffee;-4,50\n', over: object = {}) => ({
  buffer: Buffer.from(content), originalname: 'statement.csv', mimetype: 'text/csv', size: content.length, ...over,
});
const rows = [{ rowNumber: 2, date: '2026-01-31', description: 'Coffee', amountCents: -450, occurrence: 0 }];

function setup() {
  const world = buildWorld();
  const access = new AccessService(world.prisma);
  const controller = new TransactionsController(new TransactionsService(world.prisma, {} as any), access) as any;
  return { ...world, controller };
}

async function validated<T>(metatype: new () => T, payload: object) {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  return pipe.transform(payload, { type: 'body', metatype, data: '' }) as Promise<T>;
}

describe('CSV import endpoints: household and ownership', () => {
  it.each([undefined, '  ', 'household-2'])('rejects a missing or foreign X-Household-Id (%p) with 404 on both routes', async (h) => {
    const { controller } = setup();
    await expect(controller.previewImport(csvFile(), { accountId: 'A' }, as('alice'), h)).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.confirmImport({ accountId: 'A', rows }, as('alice'), h)).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([['viewer', 'bob'], ['unrelated member', 'carol']])('%s gets 404 on preview and confirm and nothing is written', async (_n, user) => {
    const { controller, data } = setup();
    const before = data.transactions.length;
    await expect(controller.previewImport(csvFile(), { accountId: 'A' }, as(user), H)).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.confirmImport({ accountId: 'A', rows }, as(user), H)).rejects.toBeInstanceOf(NotFoundException);
    expect(data.transactions).toHaveLength(before);
  });

  it('hides the account before validating the file (viewer + missing file is still 404)', async () => {
    const { controller } = setup();
    await expect(controller.previewImport(undefined, { accountId: 'A' }, as('bob'), H)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lets an owner and a child-owner guardian reach the service, but not an adult-owner guardian link', async () => {
    const { controller } = setup();
    await expect(controller.previewImport(csvFile(), { accountId: 'A' }, as('alice'), H)).resolves.toMatchObject({ totalRows: 1 });
    await expect(controller.previewImport(csvFile(), { accountId: 'K' }, as('dad'), H)).resolves.toMatchObject({ totalRows: 1 });
    await expect(controller.previewImport(csvFile(), { accountId: 'E' }, as('dad'), H)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('CSV import endpoints: payload validation', () => {
  it('rejects a missing file, a non-CSV file and a malformed mapping with 400', async () => {
    const { controller } = setup();
    await expect(controller.previewImport(undefined, { accountId: 'A' }, as('alice'), H)).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.previewImport(csvFile('x', { originalname: 'statement.pdf', mimetype: 'application/pdf' }), { accountId: 'A' }, as('alice'), H))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.previewImport(csvFile(), { accountId: 'A', mapping: '{not json' }, as('alice'), H)).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.previewImport(csvFile(), { accountId: 'A', mapping: JSON.stringify({ dateColumn: 'Date' }) }, as('alice'), H))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.previewImport(csvFile(), {
      accountId: 'A', mapping: JSON.stringify({ dateColumn: 'Date', descriptionColumn: 'Description', amountColumn: 'Amount', evil: 1 }),
    }, as('alice'), H)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a CSV with a text/plain or spreadsheet MIME type but a .csv name', async () => {
    const { controller } = setup();
    for (const mimetype of ['text/plain', 'application/vnd.ms-excel', 'application/octet-stream']) {
      await expect(controller.previewImport(csvFile(undefined, { mimetype }), { accountId: 'A' }, as('alice'), H)).resolves.toBeDefined();
    }
  });

  it('applies a user mapping, including the explicit day-first choice', async () => {
    const { controller } = setup();
    const file = csvFile('When;What;How much\n01/02/2026;Coffee;-4,50\n');
    const mapping = { dateColumn: 'When', descriptionColumn: 'What', amountColumn: 'How much' };
    const strict = await controller.previewImport(file, { accountId: 'A', mapping: JSON.stringify(mapping) }, as('alice'), H);
    const dmy = await controller.previewImport(file, { accountId: 'A', mapping: JSON.stringify({ ...mapping, dateFormat: 'DMY' }) }, as('alice'), H);

    expect(strict.rows[0].status).toBe('error');
    expect(dmy.rows[0].normalized.date).toBe('2026-02-01');
  });

  it('blank accountId and unknown fields are handled by the global pipe', async () => {
    await expect(validated(PreviewCsvImportDto, { accountId: '' })).rejects.toBeInstanceOf(BadRequestException);
    const dto = await validated(PreviewCsvImportDto, { accountId: 'A', ignored: 1 });
    expect(dto).toEqual(expect.objectContaining({ accountId: 'A' }));
    expect(dto).not.toHaveProperty('ignored');
  });

  it('keeps every confirm row field through the whitelist pipe and rejects malformed rows', async () => {
    const dto = await validated(ConfirmCsvImportDto, { accountId: 'A', rows: [{ ...rows[0], ignored: true }] });
    expect(dto.rows[0]).toEqual(rows[0]);

    for (const bad of [
      { accountId: '', rows },
      { accountId: 'A', rows: 'nope' },
      { accountId: 'A', rows: [{ ...rows[0], date: '31/01/2026' }] },
      { accountId: 'A', rows: [{ ...rows[0], amountCents: 'abc' }] },
      { accountId: 'A', rows: [{ ...rows[0], rowNumber: 0 }] },
      { accountId: 'A', rows: [{ ...rows[0], description: '' }] },
    ]) {
      await expect(validated(ConfirmCsvImportDto, bad)).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('confirm creates the rows for an owner and reports the summary', async () => {
    const { controller, data } = setup();
    const dto = await validated(ConfirmCsvImportDto, { accountId: 'A', rows });

    await expect(controller.confirmImport(dto, as('alice'), H)).resolves.toEqual({ imported: 1, skippedDuplicates: 0, errors: [] });
    expect(data.transactions.some((t) => t.accountId === 'A' && t.description === 'Coffee' && t.isManual)).toBe(true);
  });
});
