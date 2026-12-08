import { CsvImportService, fingerprintCsvTransaction } from './csv-import.service';

describe('CsvImportService.preview', () => {
  const service = new CsvImportService();

  it.each([
    ['comma', 'Date,Description,Amount\n2026-01-31,Coffee,-4.50\n'],
    ['semicolon', 'Date;Description;Amount\n31/01/2026;Coffee;-4,50\n'],
    ['tab', 'Date\tDescription\tAmount\n31-01-2026\tCoffee\t-4.50\n'],
  ])('detects a %s-delimited CSV and proposes the minimal mapping', (_, csv) => {
    const preview = service.preview(Buffer.from(csv));

    expect(preview.detectedMapping).toEqual({
      dateColumn: 'Date',
      descriptionColumn: 'Description',
      amountColumn: 'Amount',
    });
    expect(preview.rows).toHaveLength(1);
  });

  it('preserves quoted delimiters and newlines inside a description', () => {
    const preview = service.preview(Buffer.from(
      'Date;Description;Amount\n31/01/2026;"Coffee; bakery\nnear home";-4,50\n',
    ));

    expect(preview.rows[0].raw.Description).toBe('Coffee; bakery\nnear home');
  });

  it('decodes Windows-1252 column values', () => {
    const csv = Buffer.from('Date;Description;Amount\n31/01/2026;Caf\xe9;-4,50\n', 'binary');

    expect(service.preview(csv).rows[0].raw.Description).toBe('Café');
  });

  describe('strict normalization', () => {
    const one = (date: string, amount: string, description = 'Coffee') =>
      service.preview(Buffer.from(`Date;Description;Amount\n${date};${description};${amount}\n`)).rows[0];

    it.each([
      ['31/01/2026', '2026-01-31'],
      ['31-01-2026', '2026-01-31'],
      ['2026-01-31', '2026-01-31'],
    ])('accepts date %s as %s', (input, canonical) => {
      expect(one(input, '-4,50').normalized?.date).toBe(canonical);
    });

    it.each(['01/02/2026', '31/02/2026', '2026/01/31', '', '31/01/26'])(
      'rejects ambiguous or invalid date %p',
      (date) => {
        const row = one(date, '-4,50');
        expect(row.status).toBe('error');
        expect(row.normalized).toBeUndefined();
        expect(row.errors.join(' ')).toMatch(/date/i);
      },
    );

    it.each([
      ['EUR 1,234.56', 123456],
      ['1 234,56 €', 123456],
      ['1.234,56', 123456],
      ['(42.50)', -4250],
      ['-4,5', -450],
      ['+7', 700],
      ['12 EUR', 1200],
      ['−4,50', -450],
      ['EUR -4.50', -450],
      ['1.234', 123400],
      ['0,05', 5],
      ['1.234,5', 123450],
    ])('parses amount %s as %i cents', (amount, cents) => {
      expect(one('2026-01-31', amount).normalized?.amountCents).toBe(cents);
    });

    it.each(['abc', '', '1,2,3', '12..5', '1e5', '1,2345', '12abc', '0.123', '0,123'])('rejects invalid amount %p', (amount) => {
      const row = one('2026-01-31', amount);
      expect(row.status).toBe('error');
      expect(row.errors.join(' ')).toMatch(/montant/i);
    });

    it('rejects a description longer than 500 characters', () => {
      const row = one('2026-01-31', '-4,50', 'x'.repeat(501));
      expect(row.status).toBe('error');
      expect(row.errors.join(' ')).toMatch(/description/i);
      expect(one('2026-01-31', '-4,50', 'x'.repeat(500)).status).toBe('valid');
    });

    it('rejects an empty description', () => {
      const row = one('2026-01-31', '-4,50', '   ');
      expect(row.status).toBe('error');
      expect(row.errors.join(' ')).toMatch(/description/i);
    });

    it('supports Debit/Credit columns and rejects both being present', () => {
      const csv = 'Date;Libellé;Débit;Crédit\n2026-01-31;Rent;800,00;\n2026-01-31;Salary;;1 500,00\n2026-01-31;Oops;5;5\n';
      const preview = service.preview(Buffer.from(csv));

      expect(preview.detectedMapping).toMatchObject({ debitColumn: 'Débit', creditColumn: 'Crédit' });
      expect(preview.rows[0].normalized?.amountCents).toBe(-80000);
      expect(preview.rows[1].normalized?.amountCents).toBe(150000);
      expect(preview.rows[2].status).toBe('error');
    });

    it('applies a user-corrected mapping', () => {
      const csv = 'When;What;How much\n2026-01-31;Coffee;-4,50\n';
      const preview = service.preview(Buffer.from(csv), {
        dateColumn: 'When', descriptionColumn: 'What', amountColumn: 'How much',
      });

      expect(preview.rows[0].normalized).toEqual({ date: '2026-01-31', description: 'Coffee', amountCents: -450 });
    });

    it('marks every row as an error when no usable mapping exists', () => {
      const preview = service.preview(Buffer.from('A;B;C\n1;2;3\n'));

      expect(preview.detectedMapping).toBeNull();
      expect(preview.rows[0].status).toBe('error');
    });

    it('infers day-first for the whole file when any date proves it', () => {
      const preview = service.preview(Buffer.from(
        'Date;Description;Amount\n31/01/2026;A;1\n01/02/2026;B;2\n05/05/2026;C;3\n',
      ));

      expect(preview.rows.map(r => r.normalized?.date)).toEqual(['2026-01-31', '2026-02-01', '2026-05-05']);
    });

    it('lets the user explicitly resolve ambiguous dates as day-first', () => {
      const csv = Buffer.from('Date;Description;Amount\n01/02/2026;A;1\n');
      const mapping = { dateColumn: 'Date', descriptionColumn: 'Description', amountColumn: 'Amount' };

      expect(service.preview(csv, mapping).rows[0].status).toBe('error');
      expect(service.preview(csv, { ...mapping, dateFormat: 'DMY' }).rows[0].normalized?.date).toBe('2026-02-01');
    });

    it('rejects month-first evidence as an unsupported format instead of guessing', () => {
      const preview = service.preview(Buffer.from('Date;Description;Amount\n01/31/2026;A;1\n'));

      expect(preview.rows[0].status).toBe('error');
      expect(preview.rows[0].errors.join(' ')).toMatch(/date/i);
    });

    it('reports a mapping that points to a missing column', () => {
      const preview = service.preview(Buffer.from('Date;Description;Amount\n2026-01-31;A;1\n'), {
        dateColumn: 'Nope', descriptionColumn: 'Description', amountColumn: 'Amount',
      });

      expect(preview.rows[0].status).toBe('error');
      expect(preview.rows[0].errors.join(' ')).toMatch(/Nope/);
    });
  });

  describe('limits', () => {
    it('rejects empty, oversize and over-row-limit files', () => {
      expect(() => service.preview(Buffer.alloc(0))).toThrow(/vide/i);
      expect(() => service.preview(Buffer.alloc(5 * 1024 * 1024 + 1, 'a'))).toThrow(/volumineux/i);
      const rows = Array.from({ length: 10_001 }, () => '2026-01-31;x;1').join('\n');
      expect(() => service.preview(Buffer.from(`Date;Description;Amount\n${rows}\n`))).toThrow(/lignes/i);
    });
  });
});

describe('fingerprintCsvTransaction', () => {
  const row = { date: '2026-01-31', description: 'Café  Du-Coin!', amountCents: -450 };

  it('is stable across case, accents, spacing and punctuation of the description', () => {
    expect(fingerprintCsvTransaction('acc-1', row)).toBe(
      fingerprintCsvTransaction('acc-1', { ...row, description: 'cafe du coin' }),
    );
  });

  it('differs by account, date, amount and description', () => {
    const base = fingerprintCsvTransaction('acc-1', row);
    expect(fingerprintCsvTransaction('acc-2', row)).not.toBe(base);
    expect(fingerprintCsvTransaction('acc-1', { ...row, date: '2026-02-01' })).not.toBe(base);
    expect(fingerprintCsvTransaction('acc-1', { ...row, amountCents: -451 })).not.toBe(base);
    expect(fingerprintCsvTransaction('acc-1', { ...row, description: 'Bakery' })).not.toBe(base);
  });

  it('does not collide across field boundaries', () => {
    expect(fingerprintCsvTransaction('a', { date: '2026-01-31', description: 'b1', amountCents: 1 }))
      .not.toBe(fingerprintCsvTransaction('a1', { date: '2026-01-31', description: 'b', amountCents: 1 }));
  });

  it('gives repeated identical lines of one file distinct, stable fingerprints via the occurrence number', () => {
    const first = fingerprintCsvTransaction('acc-1', row);
    expect(fingerprintCsvTransaction('acc-1', row, 0)).toBe(first);
    expect(fingerprintCsvTransaction('acc-1', row, 1)).not.toBe(first);
    expect(fingerprintCsvTransaction('acc-1', row, 1)).toBe(fingerprintCsvTransaction('acc-1', row, 1));
  });

  it('returns a 64-character hex SHA-256', () => {
    expect(fingerprintCsvTransaction('acc-1', row)).toMatch(/^[0-9a-f]{64}$/);
  });
});
