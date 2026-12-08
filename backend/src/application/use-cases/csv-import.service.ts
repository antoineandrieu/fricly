import { createHash } from 'crypto';
import { Injectable, BadRequestException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_CSV_ROWS = 10_000;
export const MAX_DESCRIPTION_LENGTH = 500;

export interface CsvColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string;
  debitColumn?: string;
  creditColumn?: string;
  /** Explicit user choice that resolves ambiguous DD/MM dates. */
  dateFormat?: 'DMY';
}

export interface CsvNormalizedRow {
  date: string;
  description: string;
  amountCents: number;
}

export interface CsvPreviewRow {
  rowNumber: number;
  raw: Record<string, string>;
  normalized?: CsvNormalizedRow;
  status: 'valid' | 'error';
  errors: string[];
}

export interface CsvPreview {
  detectedMapping: CsvColumnMapping | null;
  headers: string[];
  rows: CsvPreviewRow[];
  totalRows: number;
}

const DELIMITERS = [',', ';', '\t'];
const CURRENCY_CODES = 'EUR|USD|GBP|CHF|CAD|AUD|JPY|SEK|NOK|DKK|PLN|CZK';
const SLASH_DATE = /^(\d{2})[/-](\d{2})[/-](\d{4})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function decode(input: Buffer): string {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(input);
  if (!text.includes('\uFFFD')) return text.replace(/^\uFEFF/, '');
  return new TextDecoder('windows-1252').decode(input);
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  let best = ',';
  let bestCount = -1;
  for (const delimiter of DELIMITERS) {
    const count = firstLine.split(delimiter).length - 1;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

function detectMapping(headers: string[]): CsvColumnMapping | null {
  const find = (candidates: RegExp) => headers.find(h => candidates.test(h.trim()));
  const dateColumn = find(/^(date|date\s+op[eé]ration|date\s+valeur)$/i);
  const descriptionColumn = find(/^(description|libell[eé]|label|memo|details?)$/i);
  const amountColumn = find(/^(amount|montant)$/i);
  const debitColumn = find(/^(debit|d[eé]bit)$/i);
  const creditColumn = find(/^(credit|cr[eé]dit)$/i);
  if (!dateColumn || !descriptionColumn) return null;
  if (!amountColumn && !(debitColumn && creditColumn)) return null;
  return { dateColumn, descriptionColumn, amountColumn, debitColumn, creditColumn };
}

function validCalendarDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Accepts DD/MM/YYYY, DD-MM-YYYY and YYYY-MM-DD. Day-first dates whose day and
 * month are both <= 12 are ambiguous unless `dayFirst` is established.
 */
export function parseStrictDate(value: string, dayFirst: boolean): { date?: string; error?: string } {
  const text = value.trim();
  const iso = ISO_DATE.exec(text);
  if (iso) {
    const date = validCalendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    return date ? { date } : { error: 'La date est invalide.' };
  }
  const dmy = SLASH_DATE.exec(text);
  if (!dmy) return { error: text ? 'Format de date non reconnu.' : 'La date est obligatoire.' };

  const first = Number(dmy[1]);
  const second = Number(dmy[2]);
  const year = Number(dmy[3]);
  if (second > 12) return { error: 'Les dates mois/jour ne sont pas acceptées. Utilisez JJ/MM/AAAA.' };
  const ambiguous = first <= 12 && first !== second && !dayFirst;
  if (ambiguous) return { error: 'Date ambiguë : confirmez le format jour/mois (JJ/MM/AAAA) pour l\'importer.' };
  const date = validCalendarDate(year, second, first);
  return date ? { date } : { error: 'La date est invalide.' };
}

function inferDayFirst(values: string[]): boolean {
  return values.some(value => {
    const dmy = SLASH_DATE.exec(value.trim());
    return !!dmy && Number(dmy[1]) > 12 && Number(dmy[2]) <= 12;
  });
}

/** Parses a bank amount to integer cents without floating point arithmetic. */
export function parseCurrencyToCents(value: string): { cents?: number; error?: string } {
  let text = value.replace(/[\s\u00a0\u202f]/g, '').replace(/[\u2212\u2013]/g, '-');
  if (!text) return { error: 'Le montant est obligatoire.' };

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  // Only currency symbols and well-known ISO codes at either end are noise.
  text = text
    .replace(/[€$£¥]/g, '')
    .replace(new RegExp(`^([+-]?)(${CURRENCY_CODES})`, 'i'), '$1')
    .replace(new RegExp(`(${CURRENCY_CODES})$`, 'i'), '');
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  } else if (text.startsWith('+')) {
    text = text.slice(1);
  }
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return { error: 'Le montant est invalide.' };

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  let integerPart: string;
  let fraction = '';

  const groupedBy = (separator: string, body: string) =>
    new RegExp(`^\\d{1,3}(\\${separator}\\d{3})+$`).test(body);

  if (lastComma >= 0 && lastDot >= 0) {
    const decimalIndex = Math.max(lastComma, lastDot);
    const thousands = decimalIndex === lastComma ? '.' : ',';
    integerPart = text.slice(0, decimalIndex);
    fraction = text.slice(decimalIndex + 1);
    if (!/^\d+$/.test(integerPart.split(thousands).join('')) || !groupedBy(thousands, integerPart)) {
      return { error: 'Le montant est invalide.' };
    }
    integerPart = integerPart.split(thousands).join('');
  } else if (lastComma >= 0 || lastDot >= 0) {
    const separator = lastComma >= 0 ? ',' : '.';
    const occurrences = text.split(separator).length - 1;
    const afterLast = text.slice(text.lastIndexOf(separator) + 1);
    if (occurrences > 1) {
      if (!groupedBy(separator, text)) return { error: 'Le montant est invalide.' };
      integerPart = text.split(separator).join('');
    } else if (afterLast.length === 3 && text.indexOf(separator) > 0 && text.slice(0, text.indexOf(separator)) !== '0') {
      integerPart = text.split(separator).join('');
    } else {
      integerPart = text.slice(0, text.indexOf(separator)) || '0';
      fraction = afterLast;
    }
  } else {
    integerPart = text;
  }

  if (!/^\d+$/.test(integerPart) || (fraction && !/^\d{1,2}$/.test(fraction))) return { error: 'Le montant est invalide.' };
  const cents = Number(integerPart) * 100 + Number(fraction.padEnd(2, '0') || '0');
  if (!Number.isSafeInteger(cents)) return { error: 'Le montant est invalide.' };
  return { cents: negative ? -cents : cents };
}

export function normalizeDescription(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * `occurrence` numbers identical lines inside one file (0 for the first), so two
 * genuine identical purchases both import while a re-import still matches.
 */
export function fingerprintCsvTransaction(accountId: string, row: CsvNormalizedRow, occurrence = 0): string {
  const parts: Array<string | number> = [accountId, row.date, row.amountCents, normalizeDescription(row.description)];
  if (occurrence > 0) parts.push(occurrence);
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

function resolveAmount(raw: Record<string, string>, mapping: CsvColumnMapping): { cents?: number; error?: string } {
  if (mapping.amountColumn) return parseCurrencyToCents(raw[mapping.amountColumn] ?? '');

  const debitText = (raw[mapping.debitColumn ?? ''] ?? '').trim();
  const creditText = (raw[mapping.creditColumn ?? ''] ?? '').trim();
  if (debitText && creditText) return { error: 'Le débit et le crédit sont tous les deux remplis.' };
  if (!debitText && !creditText) return { error: 'Le montant est obligatoire (débit ou crédit).' };

  const parsed = parseCurrencyToCents(debitText || creditText);
  if (parsed.cents === undefined) return parsed;
  const magnitude = Math.abs(parsed.cents);
  return { cents: debitText ? -magnitude : magnitude };
}

@Injectable()
export class CsvImportService {
  preview(input: Buffer, mapping?: CsvColumnMapping): CsvPreview {
    if (!input.length) throw new BadRequestException('Le fichier CSV est vide.');
    if (input.length > MAX_CSV_BYTES) throw new BadRequestException('Le fichier CSV est trop volumineux.');

    const text = decode(input);
    let records: string[][];
    try {
      records = parse(text, {
        delimiter: detectDelimiter(text),
        relax_column_count: true,
        skip_empty_lines: true,
      });
    } catch {
      throw new BadRequestException("Le fichier CSV n'a pas pu être lu.");
    }

    if (records.length < 2) throw new BadRequestException('Le fichier CSV ne contient aucune ligne.');
    const [headers, ...dataRows] = records;
    if (dataRows.length > MAX_CSV_ROWS) throw new BadRequestException('Le fichier CSV contient trop de lignes.');

    const detectedMapping = mapping ?? detectMapping(headers);
    const rawRows = dataRows.map(cells => {
      const raw: Record<string, string> = {};
      headers.forEach((header, i) => { raw[header] = cells[i] ?? ''; });
      return raw;
    });

    const mappingErrors = this.validateMapping(detectedMapping, headers);
    const dayFirst = detectedMapping
      ? detectedMapping.dateFormat === 'DMY' || inferDayFirst(rawRows.map(r => r[detectedMapping.dateColumn] ?? ''))
      : false;

    const rows: CsvPreviewRow[] = rawRows.map((raw, index) => {
      const rowNumber = index + 2;
      if (mappingErrors.length || !detectedMapping) {
        return { rowNumber, raw, status: 'error', errors: mappingErrors };
      }

      const errors: string[] = [];
      const date = parseStrictDate(raw[detectedMapping.dateColumn] ?? '', dayFirst);
      if (date.error) errors.push(date.error);

      const description = (raw[detectedMapping.descriptionColumn] ?? '').replace(/\s+/g, ' ').trim();
      if (!description) errors.push('La description est obligatoire.');
      else if (description.length > MAX_DESCRIPTION_LENGTH) errors.push(`La description est trop longue (${MAX_DESCRIPTION_LENGTH} caractères maximum).`);

      const amount = resolveAmount(raw, detectedMapping);
      if (amount.error) errors.push(amount.error);

      if (errors.length || date.date === undefined || amount.cents === undefined) {
        return { rowNumber, raw, status: 'error', errors };
      }
      return {
        rowNumber,
        raw,
        normalized: { date: date.date, description, amountCents: amount.cents },
        status: 'valid',
        errors: [],
      };
    });

    return { detectedMapping, headers, rows, totalRows: rows.length };
  }

  private validateMapping(mapping: CsvColumnMapping | null, headers: string[]): string[] {
    if (!mapping) return ['Colonnes introuvables : choisissez la date, la description et le montant.'];
    const required = [mapping.dateColumn, mapping.descriptionColumn];
    if (mapping.amountColumn) required.push(mapping.amountColumn);
    else if (mapping.debitColumn && mapping.creditColumn) required.push(mapping.debitColumn, mapping.creditColumn);
    else return ['Choisissez une colonne montant, ou le débit et le crédit.'];
    return required.filter(column => !headers.includes(column)).map(column => `Colonne introuvable : ${column}`);
  }
}
