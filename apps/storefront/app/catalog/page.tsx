import Link from 'next/link';
import { headers } from 'next/headers';
import Icon, { CategoryIllustration } from '../../components/storefront/Icon';
import { catalogHref } from '../../lib/catalog-links';
import {
  publicApi,
  pluralizeProducts,
  type MainCategory,
  type Products,
} from '../../lib/public-api';
import { metadata, breadcrumbsJson } from '../../lib/seo';

export const dynamic = 'force-dynamic';
export const generateMetadata = () =>
  metadata(
    'Каталог категорий — MyStore',
    'Все категории товаров и магазинов MyStore.',
    '/catalog',
    { image: '/osh-hero.webp' },
  );

type Row = { key: string; title: string; subtitle: string; href: string };

/** Real categories from the API: main categories and their subcategories. */
async function catalogRows(): Promise<Row[]> {
  const [categories, all] = await Promise.all([
    publicApi<{ items: MainCategory[] }>('/categories?inStock=false')
      .then((r) => (Array.isArray(r?.items) ? r.items : []))
      .catch(() => [] as MainCategory[]),
    publicApi<Products>('/products?pageSize=1').catch(() => null),
  ]);
  const rows: Row[] = [
    {
      key: 'all',
      title: 'Все товары',
      subtitle: all ? pluralizeProducts(all.total) : 'Все магазины',
      href: '/?inStock=false#catalog',
    },
  ];
  for (const main of categories) {
    if (!main || typeof main.id !== 'string' || main.productCount < 1) continue;
    rows.push({
      key: main.id,
      title: main.name,
      subtitle: pluralizeProducts(main.productCount),
      href: catalogHref('/', {}, { category: main.id }),
    });
    for (const sub of Array.isArray(main.subcategories)
      ? main.subcategories
      : []) {
      if (sub.productCount < 1) continue;
      rows.push({
        key: main.id + '/' + sub.name,
        title: sub.name,
        subtitle: pluralizeProducts(sub.productCount),
        href: catalogHref(
          '/',
          {},
          { category: main.id, subcategory: sub.name },
        ),
      });
    }
  }
  return rows;
}

export default async function CatalogCategoriesPage() {
  const nonce = (await headers()).get('x-nonce') || undefined;
  const rows = await catalogRows();
  return (
    <div className="sf-stack sf-catalog-page">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: breadcrumbsJson([
            { name: 'Главная', url: '/' },
            { name: 'Каталог', url: '/catalog' },
          ]),
        }}
      />
      <nav className="sf-breadcrumbs" aria-label="Хлебные крошки">
        <Link href="/">Главная</Link>
        <span>›</span>
        <span>Каталог</span>
      </nav>

      <div className="sf-catalog-page-head">
        <h1>Каталог</h1>
        <form action="/" method="get" className="sf-catalog-inline-search">
          <Icon name="search" width={18} height={18} />
          <input
            name="q"
            type="search"
            placeholder="Поиск товаров"
            aria-label="Поиск товаров"
          />
        </form>
      </div>

      <div className="sf-catalog-category-list">
        {rows.map((row) => (
          <Link
            key={row.key}
            href={row.href}
            rel={row.href.includes('?') ? 'nofollow' : undefined}
            className="sf-catalog-category-row"
          >
            <span className="sf-catalog-category-icon" aria-hidden="true">
              {row.key === 'all' ? (
                <Icon name="grid" width={26} height={26} />
              ) : (
                <CategoryIllustration category={row.title} />
              )}
            </span>
            <span className="sf-catalog-category-copy">
              <strong>{row.title}</strong>
              <small>{row.subtitle}</small>
            </span>
            <span className="sf-catalog-category-arrow" aria-hidden="true">
              <Icon name="chevronRight" width={20} height={20} />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
