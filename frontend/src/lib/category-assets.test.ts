import { describe, expect, it } from 'vitest';
import { FALLBACK_CATEGORY_ASSET, resolveCategoryAsset } from './category-assets';

describe('resolveCategoryAsset', () => {
  it('matches manifest ids, localized labels and keywords', () => {
    expect(resolveCategoryAsset({ id: 'groceries', name: 'Anything' })).toBe('groceries');
    expect(resolveCategoryAsset({ id: 'opaque-api-id', name: 'Épargne' })).toBe('savings');
    expect(resolveCategoryAsset({ name: 'Pain' })).toBe('bakery');
  });

  it('matches legacy Fricly category names', () => {
    expect(resolveCategoryAsset({ id: 'demo-cat-factures', name: 'Factures' })).toBe('energy');
    expect(resolveCategoryAsset({ id: 'random-id', name: 'Food & Drink' })).toBe('restaurants');
  });

  it('uses the safe brand fallback for missing and unknown categories', () => {
    expect(resolveCategoryAsset()).toBe(FALLBACK_CATEGORY_ASSET);
    expect(resolveCategoryAsset({ id: 'custom', name: 'Something new' })).toBe(FALLBACK_CATEGORY_ASSET);
  });
});
