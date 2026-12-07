import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  formatRating,
  pluralizeProducts,
  type query,
  type Search,
} from '../../lib/public-api';
import { catalogHref } from '../../lib/catalog-links';

const SORTS = [
  { value: 'name', label: 'По названию' },
  { value: 'price-asc', label: 'Сначала дешевле' },
  { value: 'price-desc', label: 'Сначала дороже' },
  { value: 'newest', label: 'Сначала новые' },
] as const;

type Chip = { key: string; label: string; href: string };

function formatSomInput(value: string) {
  const n = Number(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n)
    : value;
}

/**
 * Applied-filter chips built from the URL. Each chip is a link that drops
 * one parameter, so they work without JavaScript.
 */
function filterChips(
  filter: ReturnType<typeof query>,
  search: Search,
  basePath: string,
  isHome: boolean,
  categoryName?: string,
): Chip[] {
  const href = (changes: Record<string, string | string[] | null>) =>
    catalogHref(basePath, search, changes);
  const chips: Chip[] = [];
  if (filter.q)
    chips.push({ key: 'q', label: `«${filter.q}»`, href: href({ q: null }) });
  if (filter.category)
    chips.push({
      key: 'category',
      label: categoryName || filter.category,
      // Subcategories belong to the category, so they go with it.
      href: href({ category: null, subcategory: null }),
    });
  for (const sub of filter.subcategories)
    chips.push({
      key: 'subcategory:' + sub,
      label: sub,
      href: href({
        subcategory: filter.subcategories.filter((s) => s !== sub),
      }),
    });
  if (filter.city)
    chips.push({ key: 'city', label: filter.city, href: href({ city: null }) });
  if (filter.minPrice)
    chips.push({
      key: 'minPrice',
      label: `от ${formatSomInput(filter.minPrice)} сом`,
      href: href({ minPrice: null }),
    });
  if (filter.maxPrice)
    chips.push({
      key: 'maxPrice',
      label: `до ${formatSomInput(filter.maxPrice)} сом`,
      href: href({ maxPrice: null }),
    });
  if (filter.minRating)
    chips.push({
      key: 'minRating',
      label: `★ ${formatRating(Number(filter.minRating))} и выше`,
      href: href({ minRating: null }),
    });
  const inStockParam = search.inStock;
  if (
    inStockParam === 'true' ||
    (Array.isArray(inStockParam) && inStockParam[0] === 'true')
  )
    chips.push({
      key: 'inStock',
      label: 'В наличии',
      // On the home page an empty query means «in stock», so ask for all.
      href: href({ inStock: isHome ? 'false' : null }),
    });
  return chips;
}

/** Results heading, sort links and applied-filter chips above the grid. */
export default function CatalogToolbar({
  filter,
  search,
  basePath,
  title,
  total,
  isHome,
  categoryName,
  children,
}: {
  filter: ReturnType<typeof query>;
  search: Search;
  basePath: string;
  title: string;
  total: number;
  isHome: boolean;
  categoryName?: string;
  children?: ReactNode;
}) {
  const chips = filterChips(filter, search, basePath, isHome, categoryName);
  const resetHref = isHome ? '/?inStock=false#catalog' : `${basePath}#catalog`;
  return (
    <div className="sf-catalog-toolbar">
      <div className="sf-catalog-toolbar__head">
        <h2>
          {title}{' '}
          <span className="sf-catalog-toolbar__count">
            · {pluralizeProducts(total)}
          </span>
        </h2>
        {children}
      </div>
      <nav className="sf-sort-tabs" aria-label="Сортировка">
        <ul>
          {SORTS.map((sort) => {
            const active = filter.sort === sort.value;
            return (
              <li key={sort.value}>
                <Link
                  href={catalogHref(basePath, search, {
                    sort: sort.value === 'name' ? null : sort.value,
                  })}
                  rel="nofollow"
                  className={
                    active ? 'sf-sort-tab sf-sort-tab--active' : 'sf-sort-tab'
                  }
                  aria-current={active ? 'true' : undefined}
                >
                  {sort.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {chips.length > 0 && (
        <div className="sf-filter-chips">
          <span className="sf-sr-only">Применённые фильтры:</span>
          <ul>
            {chips.map((chip) => (
              <li key={chip.key}>
                <Link
                  href={chip.href}
                  rel="nofollow"
                  className="sf-filter-chip"
                  aria-label={`Убрать фильтр: ${chip.label}`}
                >
                  {chip.label}
                  <span aria-hidden="true" className="sf-filter-chip__x">
                    ×
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={resetHref}
            rel="nofollow"
            className="sf-filter-chips__reset"
          >
            Сбросить всё
          </Link>
        </div>
      )}
    </div>
  );
}
