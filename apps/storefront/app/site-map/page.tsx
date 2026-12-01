import Link from 'next/link';
import { headers } from 'next/headers';
import {
  publicApi,
  Page,
  Store,
  Products,
  Product,
  formatSom,
} from '../../lib/public-api';
import { metadata, breadcrumbsJson } from '../../lib/seo';

export const dynamic = 'force-dynamic';

export const generateMetadata = () =>
  metadata(
    'Карта сайта — MyStore',
    'Полный список разделов, магазинов и товаров на витрине MyStore.',
    '/site-map',
    { image: '/osh-hero.webp' },
  );

export default async function HtmlSitemapPage() {
  const stores: Store[] = [];
  const productsByStore = new Map<string, Product[]>();

  try {
    let page = 1;
    while (page <= 20) {
      const res = await publicApi<Page<Store>>(
        `/stores?page=${page}&pageSize=100`,
      );
      stores.push(...res.items);
      if (page * 100 >= res.total || !res.items.length) break;
      page++;
    }
  } catch {
    // Keep partial sitemap on API error
  }

  try {
    let page = 1;
    while (page <= 20) {
      const res = await publicApi<Products>(
        `/products?page=${page}&pageSize=100`,
      );
      for (const product of res.items) {
        if (!product.store?.slug || !product.id) continue;
        const list = productsByStore.get(product.store.slug) ?? [];
        list.push(product);
        productsByStore.set(product.store.slug, list);
      }
      if (page * 100 >= res.total || !res.items.length) break;
      page++;
    }
  } catch {
    // Keep partial sitemap on API error
  }

  const nonce = (await headers()).get('x-nonce') || undefined;

  return (
    <div className="sf-stack">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: breadcrumbsJson([
            { name: 'Главная', url: '/' },
            { name: 'Карта сайта', url: '/site-map' },
          ]),
        }}
      />
      <nav className="sf-breadcrumbs" aria-label="Хлебные крошки">
        <Link href="/">Главная</Link>
        <span>›</span>
        <span>Карта сайта</span>
      </nav>

      <section className="sf-panel sf-stack">
        <h1>Карта сайта</h1>
        <p className="sf-muted">
          Основные разделы, страницы магазинов и карточки товаров MyStore.
        </p>
        <h2>Разделы</h2>
        <ul>
          <li>
            <Link href="/">Главная</Link>
          </li>
          <li>
            <Link href="/catalog">Каталог категорий</Link>
          </li>
          <li>
            <Link href="/shops">Все магазины</Link>
          </li>
          <li>
            <Link href="/terms">Правила сервиса</Link>
          </li>
          <li>
            <Link href="/privacy">Обработка данных</Link>
          </li>
        </ul>
      </section>

      {stores.length > 0 && (
        <section className="sf-panel sf-stack">
          <h2>Магазины и товары</h2>
          {stores.map((store) => {
            const storeProducts = productsByStore.get(store.slug) ?? [];
            return (
              <div key={store.slug} className="sf-stack">
                <h3>
                  <Link href={`/shop/${store.slug}`}>{store.name}</Link>
                  {store.city ? ` — ${store.city}` : ''}
                </h3>
                {storeProducts.length > 0 && (
                  <ul>
                    {storeProducts.map((product) => (
                      <li key={product.id}>
                        <Link
                          href={`/shop/${store.slug}/products/${product.id}`}
                        >
                          {product.name}
                        </Link>{' '}
                        — {formatSom(product.salePriceMinor)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
