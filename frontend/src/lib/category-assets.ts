import categoryManifest from '../../public/brand/categories/manifest.json';

export const FALLBACK_CATEGORY_ASSET = 'uncategorized';

export type CategoryAssetInput = {
  id?: string | null;
  name?: string | null;
};

const normalize = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('fr-FR')
  .replace(/&/g, ' et ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const assetsById = new Map(categoryManifest.icons.map(({ id }) => [normalize(id), id]));
const assetsByTerm = new Map<string, string>();

for (const { id, labels, keywords } of categoryManifest.icons) {
  for (const term of [labels.fr, labels.en, ...keywords]) {
    assetsByTerm.set(normalize(term), id);
  }
}

// Names used by Fricly's existing API predate the richer brand taxonomy.
const legacyAliases: Record<string, string> = {
  entertainment: 'shows',
  loisirs: 'shows',
  transport: 'car',
  'food et drink': 'restaurants',
  utilities: 'energy',
  factures: 'energy',
  shopping: 'clothing',
  health: 'medical',
  sante: 'medical',
  impots: 'taxes',
};

/** Resolve API ids and French/English labels to a known brand asset, always safely. */
export function resolveCategoryAsset(category?: CategoryAssetInput | null): string {
  if (!category) return FALLBACK_CATEGORY_ASSET;

  const id = normalize(category.id ?? '');
  const directId = assetsById.get(id);
  if (directId) return directId;

  const name = normalize(category.name ?? '');
  return assetsByTerm.get(name)
    ?? legacyAliases[name]
    ?? FALLBACK_CATEGORY_ASSET;
}
