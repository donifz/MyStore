import Link from 'next/link';
import type { Product } from '../../lib/public-api';
import type { StoreOpenStatus } from '../../lib/store-hours';
import { PICKUP_TODAY_HREF } from '../../lib/storefront-links';
import BuyButton from '../BuyButton';
import Price from './Price';
import ProductPhoto from './ProductPhoto';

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
        <div className="sf-home-section__title">
          <h2 id="pickup-today-title">
            <span className="sf-section-nav__dot" aria-hidden="true" />
            Забрать сегодня
          </h2>
          <p>Магазин открыт, товар на полке — отложат после заказа</p>
        </div>
        <Link href={PICKUP_TODAY_HREF} className="sf-text-link" rel="nofollow">
          Смотреть все <span aria-hidden="true">→</span>
        </Link>
      </div>
      <ul className="sf-pickup-rail">
        {products.map((p) => {
          const href = `/shop/${p.store.slug}/products/${p.id}`;
          const open = statuses.get(p.store.slug)?.isOpen;
          return (
            <li key={p.id}>
              <article className="sf-pickup-card">
                <Link
                  href={href}
                  className="sf-pickup-card__media"
                  tabIndex={-1}
                  aria-hidden="true"
                >
                  <ProductPhoto
                    src={p.photoUrl}
                    alt={p.name}
                    category={p.category}
                  />
                </Link>
                <div className="sf-pickup-card__copy">
                  <Price minor={p.salePriceMinor} className="sf-card-price" />
                  <h3 className="sf-card-title">
                    <Link href={href}>{p.name}</Link>
                  </h3>
                  <p className="sf-card-availability sf-card-availability--success">
                    {open ? 'Забрать сегодня' : 'В наличии'} · {p.store.name}
                  </p>
                </div>
                <BuyButton product={p} card />
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
