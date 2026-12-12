import Link from 'next/link';
import type { Product } from '../../lib/public-api';
import type { StoreOpenStatus } from '../../lib/store-hours';
import Price from './Price';
import BuyButton from '../BuyButton';
import FavoriteButton from './FavoriteButton';
import ProductPhoto from './ProductPhoto';

type Availability = {
  /** Short label for the chip on the photo. */
  chip: string;
  /** Full wording for screen readers and the chip title. */
  text: string;
  tone: 'success' | 'warning' | 'muted';
};

/**
 * Availability from real stock and, when the store publishes a schedule,
 * whether it is open now. `status === undefined` means unknown.
 */
export function productAvailability(
  available: number,
  status?: StoreOpenStatus | null,
): Availability {
  if (available < 1)
    return { chip: 'Нет в наличии', text: 'Нет в наличии', tone: 'muted' };
  if (!status) return { chip: 'В наличии', text: 'В наличии', tone: 'success' };
  if (status.isOpen)
    return {
      chip: 'Сегодня',
      text: 'Забрать сегодня · отложат после заказа',
      tone: 'success',
    };
  if (status.opensAt) {
    const when = `${status.opensTomorrow ? 'завтра ' : ''}в ${status.opensAt}`;
    return {
      chip: `Откроется ${when}`,
      text: `В наличии · магазин откроется ${when}`,
      tone: 'warning',
    };
  }
  return {
    chip: 'Магазин закрыт',
    text: 'В наличии · магазин сейчас закрыт',
    tone: 'warning',
  };
}

/** Product card from the mockup: photo with status chip, price, name, store, «+». */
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
        <span
          className={`sf-card-chip sf-card-availability sf-card-availability--${availability.tone}`}
          title={availability.text}
        >
          <span aria-hidden="true">{availability.chip}</span>
          <span className="sf-sr-only">{availability.text}</span>
        </span>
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
      <div className="sf-card-body">
        <div className="sf-product-copy">
          <Price minor={p.salePriceMinor} className="sf-card-price" />
          <h3 className="sf-card-title">
            <Link href={href}>{p.name}</Link>
          </h3>
          {!storeView && (
            <p className="sf-card-meta">
              <Link className="sf-card-seller" href={'/shop/' + p.store.slug}>
                {p.store.name}
              </Link>
            </p>
          )}
        </div>
        <BuyButton product={p} card />
      </div>
    </article>
  );
}
