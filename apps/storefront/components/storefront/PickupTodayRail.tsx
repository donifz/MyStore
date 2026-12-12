import Link from 'next/link';
import type { Product } from '../../lib/public-api';
import type { StoreOpenStatus } from '../../lib/store-hours';
import { PICKUP_TODAY_HREF } from '../../lib/storefront-links';
import Icon from './Icon';
import ProductCard from './ProductCard';

const MAX_ITEMS = 6;

/**
 * Products on the shelf of open stores. Stores without a published schedule
 * are included until the API can filter by «open now».
 */
export function pickupTodayProducts(
  products: Product[],
  statuses: Map<string, StoreOpenStatus>,
): Product[] {
  return products
    .filter((p) => p.available > 0)
    .filter((p) => statuses.get(p.store.slug)?.isOpen ?? true)
    .slice(0, MAX_ITEMS);
}

export default function PickupTodayRail({
  products,
  statuses,
}: {
  products: Product[];
  statuses: Map<string, StoreOpenStatus>;
}) {
  if (!products.length) return null;
  return (
    <section className="sf-home-section" aria-labelledby="pickup-today-title">
      <div className="sf-home-section__head">
        <h2 id="pickup-today-title">Забрать сегодня</h2>
        <Link href={PICKUP_TODAY_HREF} className="sf-text-link" rel="nofollow">
          Все <Icon name="arrow" width={18} height={18} />
        </Link>
      </div>
      <div className="sf-product-grid sf-product-grid--rail">
        {products.map((p) => (
          <ProductCard
            key={p.id}
            product={p}
            openStatus={statuses.get(p.store.slug)}
          />
        ))}
      </div>
    </section>
  );
}
