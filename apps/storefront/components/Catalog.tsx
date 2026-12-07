import Link from 'next/link';
import Icon, { CategoryIllustration } from './storefront/Icon';
import { notFound } from 'next/navigation';
import {
  publicApi,
  PublicApiError,
  Products,
  Store,
  HeroSlide,
  Search,
  Page,
  query,
  pluralizeStores,
  CustomAttribute,
  findMainCategory,
  type MainCategory,
} from '../lib/public-api';
import { storeStatusMap, type StoreOpenStatus } from '../lib/store-hours';
import Pagination from './Pagination';
import Refresh from './Refresh';
import { Alert, EmptyState, LinkButton } from './ui';
import ProductCard from './storefront/ProductCard';
import CatalogFilters from './storefront/CatalogFilters';
import CollapsibleFilters from './storefront/CollapsibleFilters';
import StorefrontBanner from './storefront/StorefrontBanner';
import StoreHeroSection from './storefront/StoreHeroSection';
import HomeStoresShowcase from './storefront/HomeStoresShowcase';
import HomeTop from './storefront/HomeTop';
import HomeCategoryTiles from './storefront/HomeCategoryTiles';
import PickupTodayRail, {
  pickupTodayProducts,
} from './storefront/PickupTodayRail';
import CatalogToolbar from './storefront/CatalogToolbar';
import ReviewsWidget from './storefront/ReviewsWidget';

export default async function Catalog({
  search,
  slug,
}: {
  search: Search;
  slug?: string;
}) {
  const initialHome = !slug && Object.keys(search).length === 0;
  const filter = query(initialHome ? { inStock: 'true' } : search, slug);
  let products: Products, store: Store | undefined;
  let customAttributes: CustomAttribute[] = [];
  try {
    if (slug) {
      store = await publicApi<Store>('/stores/' + encodeURIComponent(slug));
      try {
        const raw = await publicApi<CustomAttribute[]>(
          '/stores/' + encodeURIComponent(slug) + '/custom-attributes',
        );
        customAttributes = Array.isArray(raw) ? raw : [];
      } catch {}
    }
    products = await publicApi<Products>(
      filter.params.size ? '/products?' + filter.params : '/products',
    );
  } catch (e) {
    if (slug && e instanceof PublicApiError && e.status === 404) notFound();
    return (
      <Alert variant="error">
        <h1>Не удалось загрузить каталог</h1>
        <p>Повторите попытку через несколько минут.</p>
        <LinkButton variant="secondary" href={slug ? '/shop/' + slug : '/'}>
          Повторить
        </LinkButton>
      </Alert>
    );
  }
  let stores: Store[] = [];
  let heroSlides: HeroSlide[] = [];
  let pickupCandidates: Products['items'] = [];
  let mainCategories: MainCategory[] = [];
  if (!slug) {
    const cityParam = filter.city
      ? '&city=' + encodeURIComponent(filter.city)
      : '';
    const [storesRes, slidesRes, pickupRes, categoriesRes] = await Promise.all([
      publicApi<Page<Store>>('/stores?pageSize=100' + cityParam).catch(
        () => null,
      ),
      publicApi<HeroSlide[]>('/hero-slides').catch(() => null),
      publicApi<Products>(
        '/products?inStock=true&pageSize=24' + cityParam,
      ).catch(() => null),
      publicApi<{ items: MainCategory[] }>(
        '/categories?inStock=' + filter.inStock + cityParam,
      ).catch(() => null),
    ]);
    // Each block is optional: the catalogue stays usable without it.
    if (Array.isArray(storesRes?.items)) stores = storesRes.items;
    if (Array.isArray(slidesRes)) heroSlides = slidesRes;
    if (Array.isArray(pickupRes?.items)) pickupCandidates = pickupRes.items;
    if (Array.isArray(categoriesRes?.items))
      mainCategories = categoriesRes.items.filter(
        (c) => c && typeof c.id === 'string' && Array.isArray(c.subcategories),
      );
  }
  const activeMain = findMainCategory(mainCategories, filter.category);
  const toolbarSearch = initialHome ? { inStock: 'true' } : search;
  const statuses: Map<string, StoreOpenStatus> = storeStatusMap(stores);
  const openStoreCount = stores.filter(
    (s) => statuses.get(s.slug)?.isOpen,
  ).length;
  const phone = store?.phone?.replace(/[^\d+]/g, '');
  const activeFilterCount = [
    filter.q,
    filter.category,
    filter.subcategories.length > 0,
    filter.sort !== 'name',
    filter.minPrice,
    filter.maxPrice,
    filter.minRating,
    !initialHome && filter.inStock,
  ].filter(Boolean).length;
  const filtersPanel = (
    <aside className="sf-catalog-sidebar">
      <CollapsibleFilters activeCount={activeFilterCount}>
        <CatalogFilters
          // Uncontrolled fields keep stale values on client navigation;
          // remount the form whenever the URL filters change.
          key={filter.params.toString()}
          filter={filter}
          categories={products.categories}
          mainCategories={mainCategories}
          activeMain={activeMain}
          slug={slug}
          customAttributes={customAttributes}
          search={toolbarSearch}
        />
      </CollapsibleFilters>
    </aside>
  );
  return (
    <div className={store ? 'sf-stack' : 'sf-stack sf-home'}>
      <Refresh />
      {store && (
        <nav className="sf-breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>›</span>
          <Link href="/shops">Магазины</Link>
          <span>›</span>
          <span>{store.name}</span>
        </nav>
      )}
      {!store ? (
        <>
          <h1 className="sf-sr-only">
            Товары местных магазинов
            {filter.city ? ` — ${filter.city}` : ''}
          </h1>
          {openStoreCount > 0 && (
            <p className="sf-home-open-line">
              <Icon name="pin" width={16} height={16} />
              <strong>{filter.city || 'Все города'}</strong>
              <span>
                · {pluralizeStores(openStoreCount)}{' '}
                {openStoreCount % 10 === 1 && openStoreCount % 100 !== 11
                  ? 'открыт'
                  : 'открыто'}{' '}
                сейчас
              </span>
            </p>
          )}
          <HomeTop slides={heroSlides} stores={stores} statuses={statuses} />
          <HomeCategoryTiles
            categories={mainCategories}
            active={activeMain}
            search={toolbarSearch}
          />
          <PickupTodayRail
            products={pickupTodayProducts(pickupCandidates, statuses)}
            statuses={statuses}
          />
          <HomeStoresShowcase stores={stores.slice(0, 6)} statuses={statuses} />
        </>
      ) : (
        <StoreHeroSection
          store={store}
          hasBanner={Boolean(store.banner?.imageDataUrl)}
        >
          <StorefrontBanner banner={store.banner} />
        </StoreHeroSection>
      )}
      <section id="catalog" className="sf-stack">
        <div className="sf-catalog-layout">
          {filtersPanel}
          <div className="sf-catalog-results">
            <CatalogToolbar
              filter={filter}
              search={toolbarSearch}
              basePath={slug ? '/shop/' + slug : '/'}
              categoryName={activeMain?.name}
              title={
                store
                  ? filter.category || 'Все товары'
                  : activeMain
                    ? activeMain.name
                    : filter.inStock
                      ? 'Товары в наличии'
                      : 'Все товары'
              }
              total={products.total}
              isHome={!store}
            >
              {!store && (
                <nav
                  aria-label="Наличие товаров"
                  className="sf-home-availability"
                >
                  <Link
                    href="/?inStock=true#catalog"
                    rel="nofollow"
                    aria-current={filter.inStock ? 'page' : undefined}
                  >
                    В наличии
                  </Link>
                  <Link
                    href="/?inStock=false#catalog"
                    rel="nofollow"
                    aria-current={!filter.inStock ? 'page' : undefined}
                  >
                    Все товары
                  </Link>
                </nav>
              )}
            </CatalogToolbar>
            {store && products.categories.length > 0 && (
              <div
                className="sf-store-category-tiles"
                role="navigation"
                aria-label="Категории магазина"
              >
                <Link
                  href={`/shop/${slug}#catalog`}
                  className={`sf-store-cat-tile ${!filter.category ? 'sf-store-cat-tile--active' : ''}`}
                >
                  <span className="sf-store-cat-tile__icon">
                    <Icon name="grid" width={26} height={26} />
                  </span>
                  <strong>Все товары</strong>
                </Link>
                {products.categories.map((tileCat) => {
                  const isActive = filter.category === tileCat;
                  return (
                    <Link
                      key={tileCat}
                      href={`/shop/${slug}?category=${encodeURIComponent(tileCat)}#catalog`}
                      rel="nofollow"
                      className={`sf-store-cat-tile ${isActive ? 'sf-store-cat-tile--active' : ''}`}
                    >
                      <span className="sf-store-cat-tile__icon">
                        <CategoryIllustration category={tileCat} />
                      </span>
                      <strong>{tileCat}</strong>
                    </Link>
                  );
                })}
              </div>
            )}
            {products.items.length ? (
              <div
                className={
                  store
                    ? 'sf-product-grid sf-product-grid--store'
                    : 'sf-product-grid'
                }
              >
                {products.items.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    storeView={Boolean(store)}
                    openStatus={statuses.get(p.store.slug)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={
                  filter.page > 1
                    ? 'arrow'
                    : filter.q || filter.category || filter.inStock
                      ? 'search'
                      : 'shop'
                }
                title={
                  filter.page > 1
                    ? 'На этой странице товаров нет'
                    : filter.q || filter.category || filter.inStock
                      ? 'Ничего не найдено'
                      : 'Товары пока не опубликованы.'
                }
                description={
                  filter.page > 1
                    ? 'Вернитесь на предыдущую страницу.'
                    : filter.q || filter.category || filter.inStock
                      ? 'Попробуйте другой запрос или измените фильтры.'
                      : 'Магазины смогут добавить товары после настройки витрин.'
                }
                action={
                  filter.page > 1 ? (
                    <LinkButton
                      variant="primary"
                      href={slug ? '/shop/' + slug : '/'}
                    >
                      На первую страницу
                    </LinkButton>
                  ) : filter.q || filter.category || filter.inStock ? (
                    <LinkButton
                      variant="primary"
                      href={slug ? '/shop/' + slug : '/?inStock=false#catalog'}
                      rel={slug ? undefined : 'nofollow'}
                    >
                      Сбросить фильтры
                    </LinkButton>
                  ) : (
                    <div className="sf-empty-button-group">
                      <LinkButton variant="primary" href="/shops">
                        Смотреть магазины
                      </LinkButton>
                      <LinkButton variant="secondary" href="/partner">
                        Стать продавцом
                      </LinkButton>
                    </div>
                  )
                }
              />
            )}
            <Pagination
              path={slug ? '/shop/' + slug : '/'}
              params={
                new URLSearchParams({
                  ...Object.fromEntries(filter.params),
                  ...(filter.minPrice ? { minPrice: filter.minPrice } : {}),
                  ...(filter.maxPrice ? { maxPrice: filter.maxPrice } : {}),
                  ...(filter.minRating ? { minRating: filter.minRating } : {}),
                })
              }
              page={filter.page}
              total={products.total}
            />
          </div>
        </div>
      </section>
      {store && (
        <div id="store-reviews">
          <ReviewsWidget
            slug={store.slug}
            initialAverage={store.ratingAverage}
            initialCount={store.ratingCount}
            title={`Отзывы о магазине «${store.name}»`}
          />
        </div>
      )}
    </div>
  );
}
