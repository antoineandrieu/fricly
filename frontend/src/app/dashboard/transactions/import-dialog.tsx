'use client';

import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import type { Account, ConfirmCsvRow, CsvColumnMapping, CsvPreview, CsvPreviewRow } from '@/types';

const PAGE_SIZE = 20;

type Step = 'file' | 'preview' | 'result';
type Draft = Partial<CsvColumnMapping>;

interface Summary {
  imported: number;
  skippedDuplicates: number;
  invalidRows: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

const money = (cents: number, currency: string) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(cents / 100);

const frDate = (iso: string) => iso.split('-').reverse().join('/');

function isComplete(draft: Draft): draft is CsvColumnMapping {
  return !!draft.dateColumn && !!draft.descriptionColumn && (!!draft.amountColumn || (!!draft.debitColumn && !!draft.creditColumn));
}

function defaultSelection(rows: CsvPreviewRow[]) {
  return new Set(rows.filter((row) => row.status === 'valid' && !row.duplicate).map((row) => row.rowNumber));
}

export function ImportDialog({ accounts, onImported, onClose }: {
  accounts: Account[];
  onImported: () => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>('file');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  const currency = accounts.find((account) => account.id === accountId)?.currency || 'EUR';
  const rows = preview?.rows ?? [];
  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const selectedRows = useMemo(() => rows.filter((row) => selected.has(row.rowNumber)), [rows, selected]);
  const hasInvalidSelected = selectedRows.some((row) => row.status === 'error');
  const needsDayFirst = rows.some((row) => row.errors.some((message) => message.startsWith('Ambiguous date')))
    && !!preview?.detectedMapping && preview.detectedMapping.dateFormat !== 'DMY';

  const runPreview = async (mapping?: CsvColumnMapping) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.previewCsvImport(file, accountId, mapping);
      setPreview(result);
      setDraft(result.detectedMapping ?? {});
      setSelected(defaultSelection(result.rows));
      setPage(0);
      setStep('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analyse impossible");
    } finally {
      setBusy(false);
    }
  };

  const changeColumn = (field: keyof CsvColumnMapping, value: string) => {
    const next: Draft = { ...draft, [field]: value || undefined };
    setDraft(next);
    if (isComplete(next)) void runPreview(next);
  };

  const toggle = (rowNumber: number) => {
    const next = new Set(selected);
    if (next.has(rowNumber)) next.delete(rowNumber);
    else next.add(rowNumber);
    setSelected(next);
  };

  const confirm = async () => {
    const payload: ConfirmCsvRow[] = selectedRows.flatMap((row) =>
      row.status === 'valid' && row.normalized ? [{ rowNumber: row.rowNumber, ...row.normalized, occurrence: row.occurrence }] : [],
    );
    setBusy(true);
    setError(null);
    try {
      const result = await api.confirmCsvImport(accountId, payload);
      setSummary({
        imported: result.imported,
        skippedDuplicates: result.skippedDuplicates,
        invalidRows: rows.filter((row) => row.status === 'error').length,
      });
      // The file and its parsed content are no longer needed once the import is written.
      setPreview(null);
      setFile(null);
      setSelected(new Set());
      setStep('result');
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import impossible');
    } finally {
      setBusy(false);
    }
  };

  const headers = preview?.headers ?? [];
  const columnSelect = (field: keyof CsvColumnMapping, label: string) => (
    <label className="flex flex-col gap-1 text-sm text-fricly-ink">
      {label}
      <select
        value={(draft[field] as string | undefined) ?? ''}
        onChange={(event) => changeColumn(field, event.target.value)}
        disabled={busy}
        className="rounded-xl border border-fricly-ink/30 px-2 py-1"
      >
        <option value="">—</option>
        {headers.map((header) => <option key={header} value={header}>{header}</option>)}
      </select>
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-label="Importer un CSV" className="max-h-[90vh] w-full max-w-4xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6">
        <h2 className="text-lg font-semibold text-fricly-ink">Importer un CSV</h2>

        {step === 'file' && (
          <div className="space-y-4">
            <p className="text-sm text-fricly-ink/70">Choisissez le compte, puis un export bancaire au format CSV (5 Mo et 10 000 lignes maximum). Rien n&apos;est enregistré avant votre confirmation.</p>
            <label className="flex flex-col gap-1 text-sm text-fricly-ink">
              Compte
              <select value={accountId} onChange={(event) => setAccountId(event.target.value)} className="rounded-xl border border-fricly-ink/30 px-2 py-2">
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.displayName || account.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-fricly-ink">
              Fichier CSV
              <input type="file" accept=".csv,text/csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="rounded-xl px-4 py-2 text-fricly-ink/80 hover:bg-fricly-lilac">Annuler</button>
              <button onClick={() => runPreview()} disabled={!file || !accountId || busy} className="rounded-xl bg-fricly-ink px-4 py-2 text-white hover:bg-fricly-ink/90 disabled:opacity-50">Analyser</button>
            </div>
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {columnSelect('dateColumn', 'Colonne date')}
              {columnSelect('descriptionColumn', 'Colonne libellé')}
              {columnSelect('amountColumn', 'Colonne montant')}
              {!draft.amountColumn && columnSelect('debitColumn', 'Colonne débit')}
              {!draft.amountColumn && columnSelect('creditColumn', 'Colonne crédit')}
            </div>

            {needsDayFirst && (
              <button
                onClick={() => preview.detectedMapping && runPreview({ ...preview.detectedMapping, dateFormat: 'DMY' })}
                disabled={busy}
                className="rounded-xl border border-fricly-ink px-3 py-2 text-sm text-fricly-ink hover:bg-fricly-lilac"
              >
                Interpréter les dates comme JJ/MM/AAAA
              </button>
            )}

            <div className="overflow-x-auto rounded-xl border border-fricly-ink/15">
              <table className="w-full text-sm">
                <thead className="bg-fricly-lilac/40 text-left text-xs uppercase text-fricly-ink/70">
                  <tr>
                    <th className="px-3 py-2" />
                    <th className="px-3 py-2">Ligne</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Libellé</th>
                    <th className="px-3 py-2 text-right">Montant</th>
                    <th className="px-3 py-2">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fricly-ink/10">
                  {pageRows.map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Sélectionner la ligne ${row.rowNumber}`}
                          checked={selected.has(row.rowNumber)}
                          onChange={() => toggle(row.rowNumber)}
                        />
                      </td>
                      <td className="px-3 py-2 text-fricly-ink/70">{row.rowNumber}</td>
                      <td className="px-3 py-2">{row.normalized ? frDate(row.normalized.date) : '—'}</td>
                      <td className="px-3 py-2">{row.normalized?.description ?? '—'}</td>
                      <td className="px-3 py-2 text-right">{row.normalized ? money(row.normalized.amountCents, currency) : '—'}</td>
                      <td className="px-3 py-2">
                        {row.status === 'error'
                          ? <span className="text-red-700">{row.errors.join(' · ')}</span>
                          : row.duplicate ? <span className="text-amber-700">Doublon</span> : <span className="text-green-700">Valide</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pageCount > 1 && (
              <div className="flex items-center justify-between text-sm text-fricly-ink/80">
                <span>Page {page + 1} / {pageCount}</span>
                <div className="flex gap-2">
                  <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="rounded-xl border border-fricly-ink/30 px-3 py-1 disabled:opacity-50">Précédent</button>
                  <button onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1} className="rounded-xl border border-fricly-ink/30 px-3 py-1 disabled:opacity-50">Suivant</button>
                </div>
              </div>
            )}

            {hasInvalidSelected && <p role="alert" className="text-sm text-red-700">Une ligne invalide est sélectionnée : décochez-la pour pouvoir importer.</p>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="rounded-xl px-4 py-2 text-fricly-ink/80 hover:bg-fricly-lilac">Annuler</button>
              <button
                onClick={confirm}
                disabled={busy || hasInvalidSelected || selectedRows.length === 0}
                className="rounded-xl bg-fricly-ink px-4 py-2 text-white hover:bg-fricly-ink/90 disabled:opacity-50"
              >
                {`Importer ${plural(selectedRows.length, 'ligne', 'lignes')}`}
              </button>
            </div>
          </div>
        )}

        {step === 'result' && summary && (
          <div className="space-y-4">
            <ul className="space-y-1 text-sm text-fricly-ink">
              <li>{plural(summary.imported, 'importée', 'importées')}</li>
              <li>{plural(summary.skippedDuplicates, 'doublon ignoré', 'doublons ignorés')}</li>
              <li>{plural(summary.invalidRows, 'ligne en erreur', 'lignes en erreur')}</li>
            </ul>
            <div className="flex justify-end">
              <button onClick={onClose} className="rounded-xl bg-fricly-ink px-4 py-2 text-white hover:bg-fricly-ink/90">Fermer</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
