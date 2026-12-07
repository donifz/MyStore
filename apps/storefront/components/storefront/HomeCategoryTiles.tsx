import Link from 'next/link';
import { catalogHref } from '../../lib/catalog-links';
import {
  pluralizeSubcategories,
  type MainCategory,
  type Search,
} from '../../lib/public-api';
import Icon from './Icon';

const MAX_TILES = 8;
const MAX_PHOTOS = 4;
const TONES = 8;

/** Stable 1..8 tone for a category id, so a tile keeps its colour. */
export function categoryTone(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return (hash % TONES) + 1;
}

/**
 * Tile picture by priority: a cover set in the platform admin (not in the API
 * yet), a collage of up to four product photos, or the first letter on a
 * colour picked from the category id.
 */
function TileMedia({ category }: { category: MainCategory }) {
  const photos = category.photos.slice(0, MAX_PHOTOS);
  if (photos.length > 0)
    return (
      <span
        className={`sf-category-tile__media sf-category-collage sf-category-collage--${photos.length}`}
        aria-hidden="true"
      >
        {photos.map((src, index) => (
          <img key={index} src={src} alt="" loading="lazy" decoding="async" />
        ))}
      </span>
    );
  return (
    <span
      className={`sf-category-tile__media sf-category-letter sf-category-letter--tone-${categoryTone(category.id)}`}
      aria-hidden="true"
    >
      {category.name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Main categories with products, linked to `?category=<id>`. */
export default function HomeCategoryTiles({
  categories,
  active,
  search,
}: {
  categories: MainCategory[];
  active?: MainCategory;
  search: Search;
}) {
  const shown = categories.filter((c) => c.productCount > 0);
  if (!shown.length) return null;
  return (
    <section
      className="sf-home-section"
      aria-labelledby="home-categories-title"
    >
      <div className="sf-home-section__head">
        <h2 id="home-categories-title">Категории</h2>
        {shown.length > MAX_TILES && (
          <Link href="/catalog" className="sf-text-link">
            Все категории <span aria-hidden="true">→</span>
          </Link>
        )}
      </div>
      <ul className="sf-category-tiles">
        {shown.slice(0, MAX_TILES).map((category) => {
          const isActive = active?.id === category.id;
          const subs = category.subcategories.length;
          return (
            <li key={category.id}>
              <Link
                href={catalogHref('/', search, {
                  category: category.id,
                  subcategory: null,
                })}
                rel="nofollow"
                className={
                  isActive
                    ? 'sf-category-tile sf-category-tile--active'
                    : 'sf-category-tile'
                }
                aria-current={isActive ? 'true' : undefined}
              >
                <span className="sf-category-tile__frame">
                  <TileMedia category={category} />
                  {isActive && (
                    <span
                      className="sf-category-tile__check"
                      aria-hidden="true"
                    >
                      <Icon name="check" width={14} height={14} />
                    </span>
                  )}
                </span>
                <span className="sf-category-tile__name">{category.name}</span>
                {subs > 0 && (
                  <span className="sf-category-tile__subs">
                    {pluralizeSubcategories(subs)}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
