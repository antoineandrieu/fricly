import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export interface CsvColumnMapping {
  date?: string;
  description?: string;
  amount?: string;
  debit?: string;
  credit?: string;
}

export interface CsvImportRequest {
  accountId: string;
  csvContent: string;
  mapping?: CsvColumnMapping;
  delimiter?: string;
}

interface ParsedCsvRow {
  rowNumber: number;
  raw: Record<string, string>;
  date: Date;
  description: string;
  amount: number;
  externalId: string;
}

export interface CsvImportError {
  rowNumber: number;
  message: string;
  raw?: Record<string, string>;
}

@Injectable()
export class CsvImportService {
  constructor(private prisma: PrismaService) {}

  async preview(request: CsvImportRequest, householdId: string) {
    const account = await this.getAccount(request.accountId, householdId);
    const parsed = this.parse(request);
    const databaseDuplicateIds = await this.findDuplicateExternalIds(
      account.id,
      parsed.rows.map((row) => row.externalId),
    );
    const duplicateRowNumbers = this.findDuplicateRowNumbers(parsed.rows, databaseDuplicateIds);

    const rows = parsed.rows.map((row) => ({
      rowNumber: row.rowNumber,
      date: row.date.toISOString(),
      description: row.description,
      amount: row.amount,
      externalId: row.externalId,
      isDuplicate: duplicateRowNumbers.has(row.rowNumber),
      raw: row.raw,
    }));

    return {
      accountId: account.id,
      headers: parsed.headers,
      rows,
      summary: this.summarize(rows.length, duplicateRowNumbers.size, parsed.errors.length),
      errors: parsed.errors,
    };
  }

  async commit(request: CsvImportRequest, householdId: string) {
    const account = await this.getAccount(request.accountId, householdId);
    const parsed = this.parse(request);
    const duplicateIds = await this.findDuplicateExternalIds(
      account.id,
      parsed.rows.map((row) => row.externalId),
    );

    const imported = [];
    const ignored = [];

    for (const row of parsed.rows) {
      if (duplicateIds.has(row.externalId)) {
        ignored.push({ rowNumber: row.rowNumber, reason: 'duplicate', externalId: row.externalId });
        continue;
      }

      try {
        const transaction = await this.prisma.transaction.create({
          data: {
            accountId: account.id,
            householdId,
            externalId: row.externalId,
            amount: row.amount,
            currency: account.currency,
            description: row.description,
            merchantName: row.description,
            date: row.date,
            isManual: true,
            rawData: {
              source: 'csv',
              rowNumber: row.rowNumber,
              raw: row.raw,
            },
          },
          include: { category: true, tags: true, account: true },
        });
        imported.push(transaction);
        duplicateIds.add(row.externalId);
      } catch (error: any) {
        if (error?.code === 'P2002') {
          ignored.push({ rowNumber: row.rowNumber, reason: 'duplicate', externalId: row.externalId });
          duplicateIds.add(row.externalId);
          continue;
        }
        throw error;
      }
    }

    return {
      imported,
      ignored,
      errors: parsed.errors,
      summary: {
        imported: imported.length,
        ignored: ignored.length,
        errors: parsed.errors.length,
      },
    };
  }

  private async getAccount(accountId: string, householdId: string) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, householdId },
    });

    if (!account) {
      throw new NotFoundException('Account not found');
    }

    return account;
  }

  private async findDuplicateExternalIds(accountId: string, externalIds: string[]) {
    if (externalIds.length === 0) return new Set<string>();

    const existing = await this.prisma.transaction.findMany({
      where: {
        accountId,
        externalId: { in: externalIds },
      },
      select: { externalId: true },
    });

    return new Set(existing.map((transaction) => transaction.externalId).filter(Boolean) as string[]);
  }

  private parse(request: CsvImportRequest) {
    if (!request.csvContent?.trim()) {
      throw new BadRequestException('CSV content is empty');
    }

    const delimiter = request.delimiter || this.detectDelimiter(request.csvContent);
    const records = this.parseCsv(request.csvContent, delimiter);
    const [headers, ...dataRows] = records;

    if (!headers || headers.length === 0) {
      throw new BadRequestException('CSV header row is missing');
    }

    const normalizedHeaders = headers.map((header) => header.trim());
    const mapping = this.resolveMapping(normalizedHeaders, request.mapping);
    const rows: ParsedCsvRow[] = [];
    const errors: CsvImportError[] = [];

    dataRows.forEach((values, index) => {
      const rowNumber = index + 2;
      if (values.every((value) => !value.trim())) return;

      const raw = this.toRawRow(normalizedHeaders, values);
      try {
        const date = this.parseDate(this.pick(raw, mapping.date));
        const description = this.pick(raw, mapping.description).trim();
        const amount = this.resolveAmount(raw, mapping);

        if (!description) {
          throw new Error('Description is missing');
        }

        const externalId = this.createExternalId(request.accountId, date, amount, description);
        rows.push({ rowNumber, raw, date, description, amount, externalId });
      } catch (error: any) {
        errors.push({ rowNumber, message: error.message || 'Invalid row', raw });
      }
    });

    if (rows.length === 0 && errors.length === 0) {
      throw new BadRequestException('CSV contains no transaction rows');
    }

    return { headers: normalizedHeaders, rows, errors };
  }

  private summarize(parsedRows: number, duplicates: number, errors: number) {
    return {
      parsed: parsedRows,
      importable: parsedRows - duplicates,
      duplicates,
      errors,
    };
  }

  private findDuplicateRowNumbers(rows: ParsedCsvRow[], databaseDuplicateIds: Set<string>) {
    const seen = new Set<string>();
    const duplicateRowNumbers = new Set<number>();

    for (const row of rows) {
      if (databaseDuplicateIds.has(row.externalId) || seen.has(row.externalId)) {
        duplicateRowNumbers.add(row.rowNumber);
        continue;
      }

      seen.add(row.externalId);
    }

    return duplicateRowNumbers;
  }

  private detectDelimiter(content: string) {
    const header = content.split(/\r?\n/)[0] || '';
    const candidates = [',', ';', '\t'];
    return candidates.reduce((best, candidate) =>
      header.split(candidate).length > header.split(best).length ? candidate : best,
    ',');
  }

  private parseCsv(content: string, delimiter: string) {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;

    for (let index = 0; index < content.length; index += 1) {
      const char = content[index];
      const next = content[index + 1];

      if (char === '"') {
        if (inQuotes && next === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }

      if (char === delimiter && !inQuotes) {
        row.push(field.trim());
        field = '';
        continue;
      }

      if ((char === '\n' || char === '\r') && !inQuotes) {
        if (char === '\r' && next === '\n') index += 1;
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        continue;
      }

      field += char;
    }

    row.push(field.trim());
    rows.push(row);

    return rows.filter((record) => record.some((value) => value.length > 0));
  }

  private resolveMapping(headers: string[], mapping?: CsvColumnMapping) {
    const find = (provided: string | undefined, candidates: string[]) => {
      if (provided && headers.includes(provided)) return provided;
      const normalized = headers.map((header) => ({ header, key: this.normalizeHeader(header) }));
      const found = normalized.find(({ key }) => candidates.some((candidate) => key.includes(candidate)));
      return found?.header;
    };

    const resolved = {
      date: find(mapping?.date, ['date', 'bookingdate', 'operationdate', 'datum']),
      description: find(mapping?.description, ['description', 'label', 'libelle', 'wording', 'merchant', 'memo', 'details']),
      amount: find(mapping?.amount, ['amount', 'montant', 'value']),
      debit: find(mapping?.debit, ['debit', 'withdrawal', 'sortie']),
      credit: find(mapping?.credit, ['credit', 'deposit', 'entree']),
    };

    if (!resolved.date) throw new BadRequestException('Could not detect date column');
    if (!resolved.description) throw new BadRequestException('Could not detect description column');
    if (!resolved.amount && !resolved.debit && !resolved.credit) {
      throw new BadRequestException('Could not detect amount, debit or credit column');
    }

    return resolved;
  }

  private normalizeHeader(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  private toRawRow(headers: string[], values: string[]) {
    return headers.reduce<Record<string, string>>((row, header, index) => {
      row[header] = values[index] || '';
      return row;
    }, {});
  }

  private pick(row: Record<string, string>, column?: string) {
    if (!column) return '';
    return row[column] || '';
  }

  private resolveAmount(row: Record<string, string>, mapping: Required<CsvColumnMapping>) {
    if (mapping.amount) {
      return this.parseAmount(this.pick(row, mapping.amount));
    }

    const debit = mapping.debit ? this.parseOptionalAmount(this.pick(row, mapping.debit)) : null;
    const credit = mapping.credit ? this.parseOptionalAmount(this.pick(row, mapping.credit)) : null;

    if (credit !== null && credit !== 0) return Math.abs(credit);
    if (debit !== null && debit !== 0) return -Math.abs(debit);

    throw new Error('Amount is missing');
  }

  private parseOptionalAmount(value: string) {
    if (!value?.trim()) return null;
    return this.parseAmount(value);
  }

  private parseAmount(value: string) {
    const cleaned = value
      .replace(/\s/g, '')
      .replace(/€/g, '')
      .replace(/\u00a0/g, '')
      .replace(',', '.');
    const normalized = cleaned.replace(/(?<=\d)\.(?=\d{3}(\D|$))/g, '');
    const amount = Number(normalized);

    if (!Number.isFinite(amount)) {
      throw new Error(`Invalid amount: ${value}`);
    }

    return amount;
  }

  private parseDate(value: string) {
    const trimmed = value.trim();
    if (!trimmed) throw new Error('Date is missing');

    const frenchDate = trimmed.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/);
    if (frenchDate) {
      const [, day, month, year] = frenchDate;
      const fullYear = year.length === 2 ? `20${year}` : year;
      const parsed = new Date(Date.UTC(Number(fullYear), Number(month) - 1, Number(day)));
      if (
        !Number.isNaN(parsed.getTime()) &&
        parsed.getUTCFullYear() === Number(fullYear) &&
        parsed.getUTCMonth() === Number(month) - 1 &&
        parsed.getUTCDate() === Number(day)
      ) {
        return parsed;
      }

      throw new Error(`Invalid date: ${value}`);
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid date: ${value}`);
    }

    return parsed;
  }

  private createExternalId(accountId: string, date: Date, amount: number, description: string) {
    const hash = createHash('sha256')
      .update(`${accountId}|${date.toISOString().slice(0, 10)}|${amount.toFixed(2)}|${description.trim().toLowerCase()}`)
      .digest('hex')
      .slice(0, 32);
    return `csv:${hash}`;
  }
}
