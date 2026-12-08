import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportDialog } from './import-dialog';

const { api } = vi.hoisted(() => ({ api: { previewCsvImport: vi.fn(), confirmCsvImport: vi.fn() } }));
vi.mock('@/lib/api', () => ({ api }));

const accounts: any[] = [
  { id: 'acc-1', name: 'Courant', currency: 'EUR', balance: 0, myRole: 'OWNER' },
  { id: 'acc-2', name: 'Argent de poche', currency: 'EUR', balance: 0, myRole: 'OWNER' },
  { id: 'acc-usd', name: 'Compte USD', currency: 'USD', balance: 0, myRole: 'OWNER' },
];
const mapping = { dateColumn: 'Date', descriptionColumn: 'Libellé', amountColumn: 'Montant' };
const valid = (rowNumber: number, description: string, amountCents: number, extra: object = {}) => ({
  rowNumber, raw: {}, status: 'valid', errors: [], duplicate: false, occurrence: 0,
  normalized: { date: '2026-01-31', description, amountCents }, ...extra,
});
const errorRow = (rowNumber: number, message: string) => ({
  rowNumber, raw: {}, status: 'error', errors: [message], duplicate: false, occurrence: 0,
});
const preview = (rows: any[], detectedMapping: any = mapping) => ({
  detectedMapping, headers: ['Date', 'Libellé', 'Montant', 'Débit'], rows, totalRows: rows.length,
});

const csv = new File(['Date;Libellé;Montant\n31/01/2026;Café;-4,50\n'], 'releve.csv', { type: 'text/csv' });

function setup() {
  const onImported = vi.fn();
  const onClose = vi.fn();
  render(<ImportDialog accounts={accounts} onImported={onImported} onClose={onClose} />);
  return { onImported, onClose };
}

async function analyse(result: any = preview([valid(2, 'Café', -450), valid(3, 'Salaire', 150000, { duplicate: true }), errorRow(4, 'Invalid amount')])) {
  api.previewCsvImport.mockResolvedValue(result);
  fireEvent.change(screen.getByLabelText(/fichier csv/i), { target: { files: [csv] } });
  fireEvent.click(screen.getByRole('button', { name: /analyser/i }));
  await screen.findByRole('table');
}

describe('ImportDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks for an account and a file, and disables analysis until both are provided', () => {
    setup();
    expect(screen.getByLabelText(/compte/i)).toHaveValue('acc-1');
    expect(screen.getByRole('button', { name: /analyser/i })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/fichier csv/i), { target: { files: [csv] } });
    expect(screen.getByRole('button', { name: /analyser/i })).toBeEnabled();
  });

  it('previews the chosen file for the chosen account and shows a status for every row', async () => {
    setup();
    fireEvent.change(screen.getByLabelText(/compte/i), { target: { value: 'acc-2' } });
    await analyse();

    expect(api.previewCsvImport).toHaveBeenCalledWith(csv, 'acc-2', undefined);
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('Valide')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Doublon')).toBeInTheDocument();
    expect(within(rows[2]).getByText(/invalid amount/i)).toBeInTheDocument();
    expect(within(rows[0]).getByText('Café')).toBeInTheDocument();
  });

  it('selects only new valid rows by default and counts them on the confirm button', async () => {
    setup();
    await analyse();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((b) => (b as HTMLInputElement).checked)).toEqual([true, false, false]);
    expect(screen.getByRole('button', { name: /importer 1 ligne/i })).toBeEnabled();
  });

  it('blocks confirmation while an invalid row is selected, and unblocks it when deselected', async () => {
    setup();
    await analyse();
    const boxes = screen.getAllByRole('checkbox');

    fireEvent.click(boxes[2]);
    expect(screen.getByRole('button', { name: /importer 2 ligne/i })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/ligne.*invalide/i);

    fireEvent.click(boxes[2]);
    expect(screen.getByRole('button', { name: /importer 1 ligne/i })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('formats amounts in the currency of the chosen account', async () => {
    setup();
    fireEvent.change(screen.getByLabelText(/compte/i), { target: { value: 'acc-usd' } });
    await analyse(preview([valid(2, 'Coffee', -450)]));
    expect(within(screen.getByRole('table')).getByText(/4,50/)).toHaveTextContent(/\$|USD/);
    expect(within(screen.getByRole('table')).queryByText(/€/)).not.toBeInTheDocument();
  });

  it('sends the confirmation only once when the button is clicked twice', async () => {
    setup();
    await analyse();
    api.confirmCsvImport.mockReturnValue(new Promise(() => undefined));
    const button = screen.getByRole('button', { name: /importer 1 ligne/i });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.confirmCsvImport).toHaveBeenCalledTimes(1);
  });

  it('disables confirmation when nothing is selected', async () => {
    setup();
    await analyse();
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(screen.getByRole('button', { name: /importer 0 ligne/i })).toBeDisabled();
  });

  it('confirms only the selected valid rows, with their normalized values and occurrence', async () => {
    const { onImported } = setup();
    await analyse(preview([valid(2, 'Café', -450), valid(3, 'Café', -450, { occurrence: 1 }), errorRow(4, 'Invalid amount')]));
    api.confirmCsvImport.mockResolvedValue({ imported: 2, skippedDuplicates: 0, errors: [] });
    fireEvent.click(screen.getByRole('button', { name: /importer 2 ligne/i }));

    await screen.findByText(/2 importée/i);
    expect(api.confirmCsvImport).toHaveBeenCalledWith('acc-1', [
      { rowNumber: 2, date: '2026-01-31', description: 'Café', amountCents: -450, occurrence: 0 },
      { rowNumber: 3, date: '2026-01-31', description: 'Café', amountCents: -450, occurrence: 1 },
    ]);
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it('shows an imported / duplicates / errors summary and drops the file state', async () => {
    const { onClose } = setup();
    await analyse();
    api.confirmCsvImport.mockResolvedValue({ imported: 1, skippedDuplicates: 3, errors: [] });
    fireEvent.click(screen.getByRole('button', { name: /importer 1 ligne/i }));

    await screen.findByText(/1 importée/i);
    expect(screen.getByText(/3 doublons ignorés/i)).toBeInTheDocument();
    expect(screen.getByText(/1 ligne en erreur/i)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /fermer/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the preview and shows the error when confirmation fails, without claiming success', async () => {
    const { onImported } = setup();
    await analyse();
    api.confirmCsvImport.mockRejectedValue(new Error('Compte introuvable.'));
    fireEvent.click(screen.getByRole('button', { name: /importer 1 ligne/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Compte introuvable.');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.queryByText(/importée/i)).not.toBeInTheDocument();
    expect(onImported).not.toHaveBeenCalled();
  });

  it('shows the error and stays on the file step when the preview fails', async () => {
    setup();
    api.previewCsvImport.mockRejectedValue(new Error('CSV file is too large'));
    fireEvent.change(screen.getByLabelText(/fichier csv/i), { target: { files: [csv] } });
    fireEvent.click(screen.getByRole('button', { name: /analyser/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('CSV file is too large');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /analyser/i })).toBeEnabled();
  });

  it('re-runs the preview with a corrected column mapping', async () => {
    setup();
    await analyse();
    api.previewCsvImport.mockResolvedValue(preview([valid(2, 'Café', -450)], { ...mapping, amountColumn: 'Débit' }));

    fireEvent.change(screen.getByLabelText(/colonne montant/i), { target: { value: 'Débit' } });

    await waitFor(() => expect(api.previewCsvImport).toHaveBeenLastCalledWith(csv, 'acc-1', { ...mapping, amountColumn: 'Débit' }));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
  });

  it('lets the user confirm day-first dates when the preview reports an ambiguous date', async () => {
    setup();
    await analyse(preview([errorRow(2, 'Date ambiguë : confirmez le format jour/mois (JJ/MM/AAAA) pour l\'importer.')]));
    api.previewCsvImport.mockResolvedValue(preview([valid(2, 'Café', -450)], { ...mapping, dateFormat: 'DMY' }));

    fireEvent.click(screen.getByRole('button', { name: /jj\/mm\/aaaa/i }));

    await waitFor(() => expect(api.previewCsvImport).toHaveBeenLastCalledWith(csv, 'acc-1', { ...mapping, dateFormat: 'DMY' }));
    expect(await screen.findByText('Valide')).toBeInTheDocument();
  });

  it('tells the user when the columns could not be detected and offers the selectors', async () => {
    setup();
    await analyse(preview([errorRow(2, 'Colonnes introuvables : choisissez la date, la description et le montant.')], null));
    expect(screen.getByLabelText(/colonne date/i)).toHaveValue('');
    expect(screen.getByLabelText(/colonne libellé/i)).toHaveValue('');
  });

  it('paginates long previews 20 rows at a time', async () => {
    setup();
    const rows = Array.from({ length: 25 }, (_, i) => valid(i + 2, `Ligne ${i + 1}`, -100));
    await analyse(preview(rows));

    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(21);
    fireEvent.click(screen.getByRole('button', { name: /suivant/i }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
    expect(screen.getByText('Ligne 25')).toBeInTheDocument();
  });

  it('cancels from the first step', () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: /annuler/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
