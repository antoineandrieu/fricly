import Image from 'next/image';
import { resolveCategoryAsset, type CategoryAssetInput } from '@/lib/category-assets';

export function BrandWordmark({ dark = false, decorative = false, className = '' }: {
  dark?: boolean;
  decorative?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={`/brand/logos/fricly-${dark ? 'sombre' : 'clair'}-480.png`}
      alt={decorative ? '' : 'Fricly'}
      width={480}
      height={190}
      unoptimized
      className={className}
    />
  );
}

export function WelcomeMascot({ className, sizes }: { className: string; sizes: string }) {
  return (
    <Image src="/brand/mascot/bienvenue.png" alt="" width={1448} height={1086} sizes={sizes} className={className} />
  );
}

export function CategoryIcon({ asset, className = '' }: { asset: string; className?: string }) {
  return (
    <Image src={`/brand/categories/${asset}.svg`} alt="" width={20} height={20} className={`inline-block shrink-0 ${className}`} />
  );
}

export function CategoryMark({ category, className = '' }: { category?: CategoryAssetInput | null; className?: string }) {
  return <CategoryIcon asset={resolveCategoryAsset(category)} className={className} />;
}
