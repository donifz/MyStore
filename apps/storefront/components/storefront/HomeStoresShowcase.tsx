import Link from 'next/link';
import { formatRating, type Store } from '../../lib/public-api';
import type { StoreOpenStatus } from '../../lib/store-hours';
import Icon from './Icon';

/** Compact store cards: letter avatar, rating, open status and previews. */
export default function HomeStoresShowcase({
  stores,
  statuses,
}: {
  stores: Store[];
  statuses: Map<string, StoreOpenStatus>;
}) {
  if (!stores.length) return null;

  return (
    <section
      className="sf-home-section sf-stores-strip"
      aria-labelledby="home-stores-title"
    >
      <div className="sf-home-section__head">
        <h2 id="home-stores-title">Магазины</h2>
        <Link href="/shops" className="sf-text-link">
          Все магазины <span aria-hidden="true">→</span>
        </Link>
      </div>
      <ul className="sf-store-minis">
        {stores.map((s) => {
          const status = statuses.get(s.slug);
          const previews = (s.previewPhotos ?? []).slice(0, 3);
          const hasRating = Boolean(
            s.ratingCount && s.ratingCount > 0 && s.ratingAverage,
          );
          return (
            <li key={s.slug}>
              <Link href={'/shop/' + s.slug} className="sf-store-mini">
                <span className="sf-store-mini__head">
                  <span className="sf-store-mini__mono" aria-hidden="true">
                    {s.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="sf-store-mini__title">
                    <strong>{s.name}</strong>
                    <span className="sf-store-mini__meta">
                      {s.city || 'Кыргызстан'} ·{' '}
                      {hasRating ? (
                        <>
                          <span aria-hidden="true">★</span>
                          <span className="sf-sr-only">Рейтинг</span>{' '}
                          {formatRating(s.ratingAverage!)} ({s.ratingCount})
                        </>
                      ) : (
                        'Новый'
                      )}
                    </span>
                  </span>
                  {status && (
                    <span
                      className={
                        status.isOpen
                          ? 'sf-store-mini__status sf-store-mini__status--open'
                          : 'sf-store-mini__status'
                      }
                    >
                      {status.isOpen ? 'Открыто' : 'Закрыто'}
                    </span>
                  )}
                </span>
                {previews.length > 0 ? (
                  <span className="sf-store-mini__thumbs" aria-hidden="true">
                    {previews.map((src, index) => (
                      <img key={index} src={src} alt="" loading="lazy" />
                    ))}
                  </span>
                ) : s.categories && s.categories.length > 0 ? (
                  <span className="sf-store-mini__cats">
                    {s.categories.slice(0, 3).map((category) => (
                      <span key={category}>{category}</span>
                    ))}
                  </span>
                ) : null}
                <span className="sf-store-mini__features">
                  {s.pickupEnabled !== false && (
                    <span className="sf-store-mini__pill">
                      <Icon name="shop" width={12} height={12} />
                      Самовывоз
                    </span>
                  )}
                  {s.deliveryEnabled && (
                    <span className="sf-store-mini__pill sf-store-mini__pill--primary">
                      <Icon name="truck" width={12} height={12} />
                      Доставка
                    </span>
                  )}
                  {s.phone && (
                    <span className="sf-store-mini__pill">
                      <Icon name="phone" width={12} height={12} />
                      Связь
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
