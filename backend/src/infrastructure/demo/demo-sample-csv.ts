/**
 * The only CSV the public demo can import. Fixed content, dates relative to "today" so the rows
 * always land in the recent window. Never read from a request.
 */
const ROWS: Array<[daysAgo: number, label: string, amount: string]> = [
  [2, 'Boulangerie du Marché', '-6,80'],
  [3, 'Pharmacie Centrale', '-18,40'],
  [4, 'Remboursement ami', '45,00'],
  [6, 'Cinéma Le Royal', '-24,00'],
  [7, 'Fleuriste Rose', '-32,50'],
  [9, 'Librairie Page 42', '-27,90'],
  [11, 'Garage Dupont', '-89,00'],
  [13, 'Vente en ligne', '120,00'],
];

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function sampleCsv(now: Date = new Date()): Buffer {
  const lines = ['Date;Libellé;Montant'];
  for (const [daysAgo, label, amount] of ROWS) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
    lines.push(`${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()};${label};${amount}`);
  }
  return Buffer.from(lines.join('\n') + '\n', 'utf8');
}
