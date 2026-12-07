import Link from 'next/link';
import {
  getCategoryPlaceholder,
  hasCategoryPhoto,
} from '../../lib/category-placeholder';
import { CategoryIllustration } from './Icon';

const MAX_TILES = 8;

/** Category tiles on the home page; photos are shared category placeholders. */
export default function HomeCategoryTiles({
  categories,
  active,
}: {
  categories: string[];
  active: string;
}) {
  if (!categories.length) return null;
  return (
    <section
      className="sf-home-section"
      aria-labelledby="home-categories-title"
    >
      <div className="sf-home-section__head">
        <h2 id="home-categories-title">Категории</h2>
        {categories.length > MAX_TILES && (
          <Link href="/catalog" className="sf-text-link">
            Все категории <span aria-hidden="true">→</span>
          </Link>
        )}
      </div>
      <ul className="sf-category-tiles">
        {categories.slice(0, MAX_TILES).map((category) => (
          <li key={category}>
            <Link
              href={`/?category=${encodeURIComponent(category)}#catalog`}
              rel="nofollow"
              className={
                active === category
                  ? 'sf-category-tile sf-category-tile--active'
                  : 'sf-category-tile'
              }
              aria-current={active === category ? 'true' : undefined}
            >
              <span className="sf-category-tile__media" aria-hidden="true">
                {hasCategoryPhoto(category) ? (
                  <img
                    src={getCategoryPlaceholder(category)}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <CategoryIllustration category={category} />
                )}
              </span>
              <span className="sf-category-tile__name">{category}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
