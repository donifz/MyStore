import Link from 'next/link';
import {
  formatRating,
  pluralizeReviews,
  type Product,
} from '../../lib/public-api';
import type { StoreOpenStatus } from '../../lib/store-hours';
import Price from './Price';
import BuyButton from '../BuyButton';
import FavoriteButton from './FavoriteButton';
import ProductPhoto from './ProductPhoto';

type Availability = {
  text: string;
  tone: 'success' | 'warning' | 'muted';
};

/**
 * Availability line from real stock and, when the store publishes a
 * schedule, whether it is open now. `status === undefined` means unknown.
 */
export function productAvailability(
  available: number,
  status?: StoreOpenStatus | null,
): Availability {
  if (available < 1) return { text: 'Нет в наличии', tone: 'muted' };
  if (!status) return { text: 'В наличии', tone: 'success' };
  if (status.isOpen)
    return {
      text: 'Забрать сегодня · отложат после заказа',
      tone: 'success',
    };
  if (status.opensAt)
    return {
      text: `В наличии · магазин откроется ${status.opensTomorrow ? 'завтра ' : ''}в ${status.opensAt}`,
      tone: 'warning',
    };
  return { text: 'В наличии · магазин сейчас закрыт', tone: 'warning' };
}

export default function ProductCard({
  product: p,
  storeView = false,
  openStatus,
}: {
  product: Product;
  storeView?: boolean;
  openStatus?: StoreOpenStatus | null;
}) {
  const href = `/shop/${p.store.slug}/products/${p.id}`;
  const hasRating = Boolean(
    p.ratingCount && p.ratingCount > 0 && p.ratingAverage,
  );
  const photoCount = Math.min(p.photoUrls?.length ?? 0, 5);
  const unavailable = p.available < 1;
  const availability = productAvailability(p.available, openStatus);

  return (
    <article
      className={[
        'sf-product-card',
        storeView ? 'sf-product-card--store' : '',
        unavailable ? 'sf-product-card--unavailable' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="sf-card-media">
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <div className="sf-product-cover">
            <ProductPhoto src={p.photoUrl} alt={p.name} category={p.category} />
          </div>
        </Link>
        {!storeView && p.category && (
          <span className="sf-card-category-tag sf-card-category-tag--default">
            {p.category}
          </span>
        )}
        <FavoriteButton product={p} />
        {photoCount > 1 && (
          <span className="sf-card-dots" aria-hidden="true">
            {Array.from({ length: photoCount }, (_, i) => (
              <span
                key={i}
                className={
                  i === 0
                    ? 'sf-card-dots__dot sf-card-dots__dot--active'
                    : 'sf-card-dots__dot'
                }
              />
            ))}
          </span>
        )}
      </div>
      <div className="sf-product-copy">
        <Price minor={p.salePriceMinor} className="sf-card-price" />
        <h3 className="sf-card-title">
          <Link href={href}>{p.name}</Link>
        </h3>
        {(hasRating || !storeView) && (
          <p className="sf-card-meta">
            {hasRating && (
              <span className="sf-card-rating">
                <span className="sf-star-glyph" aria-hidden="true">
                  ★
                </span>{' '}
                <span className="sf-sr-only">Рейтинг</span>
                {formatRating(p.ratingAverage!)} ·{' '}
                {pluralizeReviews(p.ratingCount!)}
                {!storeView && ' · '}
              </span>
            )}
            {!storeView && (
              <Link className="sf-card-seller" href={'/shop/' + p.store.slug}>
                {p.store.name}
              </Link>
            )}
          </p>
        )}
        <p
          className={`sf-card-availability sf-card-availability--${availability.tone}`}
        >
          {availability.text}
        </p>
      </div>
      <BuyButton product={p} card />
    </article>
  );
}
