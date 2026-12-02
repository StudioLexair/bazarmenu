import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from 'react';
import { fetchBazarProductImage, type BazarProduct } from '../lib/bazar';
import { BazarImage } from './BazarImage';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  product: Pick<BazarProduct, 'id' | 'image_url' | 'thumb_url' | 'has_image'>;
  /** Shown when the product has no image at all. */
  fallback?: ReactNode;
};

/**
 * Lists load a ≤ 20 KB thumbnail. Legacy products without thumbnail fetch their full image only when the card renders
 * (never in the list query), so a page of results no longer downloads every Base64 photo up front.
 */
export function BazarProductImage({ product, fallback = null, ...props }: Props) {
  const direct = product.thumb_url || product.image_url || '';
  const needsFetch = !direct && product.has_image === true;
  const [fetched, setFetched] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!needsFetch) return;
    let alive = true;
    void fetchBazarProductImage(product.id).then((url) => { if (alive) setFetched({ id: product.id, url }); });
    return () => { alive = false; };
  }, [needsFetch, product.id]);
  const src = direct || (fetched?.id === product.id ? fetched.url : '');
  if (!src && !needsFetch) return <>{fallback}</>;
  return <BazarImage {...props} src={src || undefined} />;
}
