import ProductGallery from '../../../../../components/storefront/ProductGallery';
import ProductCard from '../../../../../components/storefront/ProductCard';
import Icon from '../../../../../components/storefront/Icon';
import { Alert } from '../../../../../components/ui';
import Price from '../../../../../components/storefront/Price';
import BuyButton from '../../../../../components/BuyButton';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  publicApi,
  PublicApiError,
  Product,
  Products,
  formatSom,
} from '../../../../../lib/public-api';
import { metadata, productJson, breadcrumbsJson } from '../../../../../lib/seo';
import Refresh from '../../../../../components/Refresh';
import VariantSelector from '../../../../../components/storefront/VariantSelector';
import ReviewsWidget from '../../../../../components/storefront/ReviewsWidget';
import { getStoreOpenStatus } from '../../../../../lib/store-hours';
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string; id: string }> };
async function load(params: Props['params']) {
  const { slug, id } = await params;
  return publicApi<Product>(
    '/stores/' +
      encodeURIComponent(slug) +
      '/products/' +
      encodeURIComponent(id),
  );
}
export async function generateMetadata({ params }: Props) {
  try {
    const p = await load(params);
    const photo = p.photoUrls?.[0] || p.photoUrl || '/osh-hero.webp';
    const rawDesc = p.description?.trim();
    const description = rawDesc
      ? rawDesc
      : `Купить ${p.name}${p.category ? ` (${p.category})` : ''} за ${formatSom(p.salePriceMinor)} в магазине ${p.store.name}, ${p.store.city}. ${p.available > 0 ? 'В наличии.' : 'Наличие уточняйте в магазине.'}`;
    return metadata(
      p.name + ' — ' + p.store.name + ' | MyStore',
      description,
      `/shop/${p.store.slug}/products/${p.id}`,
      {
        image: photo,
        type: 'article',
      },
    );
  } catch (e) {
    if (e instanceof PublicApiError && e.status === 404) notFound();
    return metadata(
      'Товар временно недоступен — MyStore',
      'Попробуйте позднее.',
      '/',
      true,
    );
  }
}
export default async function ProductPage({ params }: Props) {
  const requested = await params;
  let v: Product;
  try {
    v = await load(params);
  } catch (e) {
    if (e instanceof PublicApiError && (e.status === 404 || e.status === 400))
      notFound();
    return (
      <Alert variant="error">
        <h1>Не удалось загрузить товар</h1>
        <p>Попробуйте позднее.</p>
      </Alert>
    );
  }
  if (v.store.slug !== requested.slug)
    permanentRedirect(`/shop/${v.store.slug}/products/${v.id}`);
  const phone = v.store.phone?.replace(/[^\d+]/g, '');

  let related: Product[] = [];
  let relatedFromStore = true;
  try {
    related = (
      await publicApi<Products>(
        '/products?store=' + encodeURIComponent(v.store.slug) + '&pageSize=7',
      )
    ).items
      .filter((p) => p.id !== v.id)
      .slice(0, 6);
    if (related.length === 0 && v.category) {
      relatedFromStore = false;
      related = (
        await publicApi<Products>(
          '/products?category=' +
            encodeURIComponent(v.category) +
            '&pageSize=7',
        )
      ).items
        .filter((p) => p.id !== v.id)
        .slice(0, 6);
    }
  } catch {
    /* Product remains available. */
  }
  const openStatus = getStoreOpenStatus(v.store);
  const pickupToday = v.available > 0 && openStatus?.isOpen === true;
  const storePlace = [v.store.city, v.store.address].filter(Boolean).join(', ');
  const nonce = (await headers()).get('x-nonce') || undefined;
  const customAttrs = Object.entries(v.attributes ?? {}).filter(
    ([, value]) => value !== '' && value !== null && value !== undefined,
  );
  return (
    <div className="sf-stack sf-product-page">
      <Refresh />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: productJson(v) }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: breadcrumbsJson([
            { name: 'Главная', url: '/' },
            { name: 'Магазины', url: '/shops' },
            { name: v.store.name, url: `/shop/${v.store.slug}` },
            { name: v.name, url: `/shop/${v.store.slug}/products/${v.id}` },
          ]),
        }}
      />
      <nav className="sf-breadcrumbs" aria-label="Хлебные крошки">
        <Link href="/">Главная</Link>
        <span>/</span>
        <Link href={'/shop/' + v.store.slug}>{v.store.name}</Link>
        {v.category && (
          <>
            <span>/</span>
            <Link
              href={'/?category=' + encodeURIComponent(v.category)}
              rel="nofollow"
            >
              {v.category}
            </Link>
          </>
        )}
      </nav>
      <article className="sf-detail-layout">
        <div className="sf-detail-media">
          <ProductGallery
            photoUrl={v.photoUrl}
            photoUrls={v.photoUrls}
            name={v.name}
            category={v.category}
            product={v}
          />
          {pickupToday && (
            <span className="sf-detail-chip">Забрать сегодня</span>
          )}
        </div>
        <aside className="sf-purchase-panel" aria-label="Покупка товара">
          <Link className="sf-detail-store" href={'/shop/' + v.store.slug}>
            <span className="sf-detail-store__mono" aria-hidden="true">
              {v.store.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="sf-detail-store__name">{v.store.name}</span>
            {openStatus && (
              <span
                className={
                  openStatus.isOpen
                    ? 'sf-detail-store__status sf-detail-store__status--open'
                    : 'sf-detail-store__status'
                }
              >
                · {openStatus.isOpen ? 'Открыто' : 'Закрыто'}
              </span>
            )}
          </Link>
          <h1 className="sf-detail-heading">{v.name}</h1>
          <Price minor={v.salePriceMinor} className="sf-detail-price" />
          <p
            className={
              v.available > 0
                ? 'sf-detail-stock sf-detail-stock--in'
                : 'sf-detail-stock'
            }
          >
            <span className="sf-detail-stock__dot" aria-hidden="true" />
            {v.available > 0
              ? `В наличии: ${v.available} шт.`
              : 'Нет в наличии'}
          </p>
          <BuyButton product={v} />
          <VariantSelector
            currentId={v.id}
            storeSlug={v.store.slug}
            variants={v.variants}
          />
          <div className="sf-detail-pickup">
            <Icon name="pin" width={22} height={22} />
            <span>
              <strong>
                {pickupToday ? 'Самовывоз сегодня' : 'Самовывоз из магазина'}
              </strong>
              <small>
                {v.store.name}
                {storePlace ? ', ' + storePlace : ''}
              </small>
            </span>
          </div>
          {phone && (
            <div className="sf-detail-contacts">
              <a className="sf-contact-link" href={'tel:' + phone}>
                <Icon name="phone" width={16} height={16} />
                Позвонить в магазин
              </a>
            </div>
          )}
        </aside>
        <div className="sf-detail-copy">
          <section id="description" className="sf-detail-section">
            <h2>Описание</h2>
            <p className="sf-product-description">
              {v.description?.trim() ||
                `${v.name}${v.category ? ` из категории «${v.category}»` : ''} в магазине «${v.store.name}» (${v.store.city}). Цена — ${formatSom(v.salePriceMinor)}. ${v.available > 0 ? `В наличии (${v.available} шт.).` : 'Уточняйте наличие в магазине.'}`}
            </p>
          </section>
          <section id="details" className="sf-detail-section">
            <h2>Характеристики</h2>
            <dl className="sf-specs">
              <div>
                <dt>Категория</dt>
                <dd>{v.category || 'Без категории'}</dd>
              </div>
              {v.size && (
                <div>
                  <dt>Размер</dt>
                  <dd>{v.size}</dd>
                </div>
              )}
              {v.color && (
                <div>
                  <dt>Цвет</dt>
                  <dd>{v.color}</dd>
                </div>
              )}
              {v.sku && (
                <div>
                  <dt>Артикул</dt>
                  <dd>{v.sku}</dd>
                </div>
              )}
              {customAttrs.map(([attrKey, attrVal]) => (
                <div key={attrKey}>
                  <dt>{attrKey}</dt>
                  <dd>{String(attrVal)}</dd>
                </div>
              ))}
              <div>
                <dt>Магазин</dt>
                <dd>
                  <Link href={'/shop/' + v.store.slug}>{v.store.name}</Link>
                </dd>
              </div>
              <div>
                <dt>Отзывы о магазине</dt>
                <dd className="sf-seller-stats">
                  {v.store.ratingCount &&
                  v.store.ratingCount > 0 &&
                  v.store.ratingAverage
                    ? `★ ${v.store.ratingAverage.toFixed(1).replace('.', ',')} · ${v.store.ratingCount}`
                    : 'Пока нет отзывов'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </article>
      {related.length > 0 && (
        <section className="sf-home-section sf-detail-related">
          <div className="sf-home-section__head">
            <h2>
              {relatedFromStore ? `Ещё в ${v.store.name}` : 'Похожие товары'}
            </h2>
            <Link
              className="sf-text-link"
              href={
                relatedFromStore
                  ? '/shop/' + v.store.slug
                  : '/?category=' + encodeURIComponent(v.category || '')
              }
              rel={relatedFromStore ? undefined : 'nofollow'}
            >
              Все <Icon name="arrow" width={18} height={18} />
            </Link>
          </div>
          <div className="sf-product-grid sf-product-grid--rail sf-related-grid">
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                storeView={relatedFromStore}
              />
            ))}
          </div>
        </section>
      )}
      <div id="product-reviews">
        <ReviewsWidget
          slug={v.store.slug}
          productId={v.id}
          initialAverage={v.ratingAverage}
          initialCount={v.ratingCount}
          title={`Отзывы о товаре «${v.name}»`}
        />
      </div>
    </div>
  );
}
