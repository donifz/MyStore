import Link from 'next/link';
import type { Store } from '../../lib/public-api';
import type { StoreOpenStatus } from '../../lib/store-hours';
import Icon from './Icon';

const MAX_STORES = 5;

/**
 * Store cards from the mockup: cover photo, letter logo over it, name and
 * open status; the last cell invites shops to join.
 */
export default function HomeStoresShowcase({
  stores,
  statuses,
}: {
  stores: Store[];
  statuses: Map<string, StoreOpenStatus>;
}) {
  if (!stores.length) return null;
  const shown = stores.slice(0, MAX_STORES);

  return (
    <section
      className="sf-home-section sf-stores-strip"
      aria-labelledby="home-stores-title"
    >
      <div className="sf-home-section__head">
        <h2 id="home-stores-title">Магазины</h2>
        {stores.length > shown.length && (
          <Link href="/shops" className="sf-text-link">
            Все <Icon name="arrow" width={18} height={18} />
          </Link>
        )}
      </div>
      <ul className="sf-store-minis">
        {shown.map((s, index) => {
          const status = statuses.get(s.slug);
          const cover = s.banner?.imageDataUrl || s.previewPhotos?.[0];
          return (
            <li key={s.slug}>
              <Link href={'/shop/' + s.slug} className="sf-store-mini">
                <span
                  className={`sf-store-mini__cover sf-store-mini__cover--tone-${(index % 4) + 1}`}
                  aria-hidden="true"
                >
                  {cover && (
                    <img src={cover} alt="" loading="lazy" decoding="async" />
                  )}
                </span>
                <span className="sf-store-mini__head">
                  <span
                    className={`sf-store-mini__mono sf-store-mini__mono--tone-${(index % 4) + 1}`}
                    aria-hidden="true"
                  >
                    {s.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="sf-store-mini__title">
                    <strong>{s.name}</strong>
                    <span className="sf-store-mini__meta">
                      {s.city || 'Кыргызстан'}
                      {s.deliveryEnabled ? ' · Доставка' : ''}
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
                </span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link href="/partner" className="sf-store-partner">
            <strong>
              Ваш магазин
              <br />
              на MyStore
            </strong>
            <span className="sf-store-partner__cta">Стать партнёром</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
