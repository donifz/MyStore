import Link from 'next/link';
import {
  pluralizeProducts,
  type HeroSlide,
  type Store,
} from '../../lib/public-api';
import type { StoreOpenStatus } from '../../lib/store-hours';
import { PICKUP_TODAY_HREF } from '../../lib/storefront-links';
import Icon, { CategoryIllustration } from './Icon';
import MarketplaceHero from './MarketplaceHero';

function StoreThumb({ store }: { store: Store }) {
  const src = store.banner?.imageDataUrl || store.previewPhotos?.[0];
  if (src) return <img src={src} alt="" loading="lazy" />;
  return <CategoryIllustration category={store.categories?.[0] || 'Все'} />;
}

/** Home top row: promo carousel, «Открыто сейчас» and «Забрать сегодня». */
export default function HomeTop({
  slides,
  stores,
  statuses,
}: {
  slides: HeroSlide[];
  stores: Store[];
  statuses: Map<string, StoreOpenStatus>;
}) {
  const openStores = stores
    .filter((store) => statuses.get(store.slug)?.isOpen)
    .slice(0, 3);
  return (
    <div className="sf-home-top">
      <div className="sf-home-top__hero">
        <MarketplaceHero compact slides={slides} />
      </div>
      <div className="sf-home-top__aside">
        {openStores.length > 0 && (
          <section className="sf-open-now" aria-labelledby="open-now-title">
            <div className="sf-open-now__head">
              <h2 id="open-now-title">Открыто сейчас</h2>
              <Link href="/shops" className="sf-text-link">
                Все <span aria-hidden="true">→</span>
              </Link>
            </div>
            <ul className="sf-open-now__list">
              {openStores.map((store) => (
                <li key={store.slug}>
                  <Link
                    href={'/shop/' + store.slug}
                    className="sf-open-now__row"
                  >
                    <span className="sf-open-now__thumb" aria-hidden="true">
                      <StoreThumb store={store} />
                    </span>
                    <span className="sf-open-now__copy">
                      <strong>{store.name}</strong>
                      <span className="sf-open-now__until">
                        {statuses.get(store.slug)!.label}
                      </span>
                    </span>
                    {store.productCount !== undefined && (
                      <span className="sf-open-now__count">
                        {pluralizeProducts(store.productCount)}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Link
          href={PICKUP_TODAY_HREF}
          className="sf-pickup-promo"
          rel="nofollow"
        >
          <span className="sf-pickup-promo__icon" aria-hidden="true">
            <Icon name="shop" />
          </span>
          <span className="sf-pickup-promo__copy">
            <strong>Забрать сегодня</strong>
            <span>Товары в наличии в открытых магазинах</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
