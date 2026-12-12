import Link from 'next/link';
import { catalogHref } from '../../lib/catalog-links';
import type { HeroSlide, MainCategory, Search } from '../../lib/public-api';
import { PICKUP_TODAY_HREF } from '../../lib/storefront-links';
import Icon from './Icon';
import MarketplaceHero from './MarketplaceHero';

type Panel = {
  key: string;
  title: string;
  href: string;
  photo?: string;
  nofollow?: boolean;
};

/**
 * Two small panels next to the promo carousel: the two largest main
 * categories, or «Забрать сегодня» and «Магазины» when there are none yet.
 */
function sidePanels(categories: MainCategory[], search: Search): Panel[] {
  const top: Panel[] = categories
    .filter((c) => c.productCount > 0)
    .slice(0, 2)
    .map((c) => ({
      key: c.id,
      title: c.name,
      href: catalogHref('/', search, { category: c.id, subcategory: null }),
      photo: c.photos[0],
      nofollow: true,
    }));
  const fallback: Panel[] = [
    {
      key: 'pickup',
      title: 'Забрать сегодня',
      href: PICKUP_TODAY_HREF,
      nofollow: true,
    },
    { key: 'shops', title: 'Магазины', href: '/shops' },
  ];
  return [...top, ...fallback].slice(0, 2);
}

/** Home top row: big promo panel (admin slides) and two category panels. */
export default function HomeTop({
  slides,
  categories,
  search,
}: {
  slides: HeroSlide[];
  categories: MainCategory[];
  search: Search;
}) {
  const panels = sidePanels(categories, search);
  return (
    <div className="sf-home-top">
      <div className="sf-home-top__hero">
        <MarketplaceHero compact slides={slides} />
      </div>
      <div className="sf-home-top__aside">
        {panels.map((panel, index) => (
          <Link
            key={panel.key}
            href={panel.href}
            rel={panel.nofollow ? 'nofollow' : undefined}
            className={`sf-hero-panel sf-hero-panel--${index === 0 ? 'coral' : 'lilac'}`}
          >
            <h2 className="sf-hero-panel__title">{panel.title}</h2>
            <span className="sf-hero-panel__go" aria-hidden="true">
              <Icon name="arrow" width={18} height={18} />
            </span>
            <span className="sf-hero-panel__photo" aria-hidden="true">
              {panel.photo && (
                <img src={panel.photo} alt="" loading="lazy" decoding="async" />
              )}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
