import { cache } from 'react';
export type ReviewItem = {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  verifiedBuyer?: boolean;
};
export type BusinessInterval = { open: string; close: string };
export type Store = {
  banner?: StorefrontBanner | null;
  timeZone?: string;
  businessSchedule?: BusinessInterval[][] | null;
  previewPhotos?: string[];
  district?: string;
  pickupEnabled?: boolean;
  deliveryEnabled?: boolean;
  productCount?: number;
  ratingAverage?: number;
  ratingCount?: number;
  categories?: string[];
  shopType?: string;
  slug: string;
  name: string;
  description: string;
  city: string;
  address?: string;
  phone?: string;
  hours?: string;
};
export type HeroSlide = {
  id?: string;
  sortOrder: number;
  isActive: boolean;
  badge: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonUrl: string;
  imageUrl?: string | null;
  mobileImageUrl?: string | null;
  hideOverlay?: boolean;
  onlyImage?: boolean;
  bgGradient: string;
};
export type StorefrontBanner = { imageDataUrl: string };
export type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  size?: string;
  color?: string;
  salePriceMinor: number;
  available: number;
};
export type Product = {
  size?: string;
  color?: string;
  sku?: string;
  photoUrl?: string;
  photoUrls?: string[];
  ratingAverage?: number;
  ratingCount?: number;
  attributes?: Record<string, string | number>;
  id: string;
  name: string;
  description: string;
  category: string;
  salePriceMinor: number;
  available: number;
  store: Store;
  variants?: ProductVariant[];
};
export type CustomAttribute = {
  id: string;
  shopId: string;
  name: string;
  key: string;
  type: 'string' | 'number' | 'select';
  options: string[];
  filterable: boolean;
};
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type Products = Page<Product> & { categories: string[] };
/** A shop's own category inside a main category, with its product count. */
export type Subcategory = { name: string; productCount: number };
/** Main (platform) category from `/categories`; only ones with products. */
export type MainCategory = {
  id: string;
  name: string;
  productCount: number;
  subcategories: Subcategory[];
  photos: string[];
};
/** The main category a `?category=` value names, by id or legacy name. */
export function findMainCategory(
  categories: MainCategory[],
  value: string,
): MainCategory | undefined {
  if (!value) return undefined;
  return categories.find((c) => c.id === value || c.name === value);
}
export type Search = Record<string, string | string[] | undefined>;
export class PublicApiError extends Error {
  constructor(public status: number) {
    super('Public API unavailable');
  }
}
export const publicApi = cache(async <T>(path: string): Promise<T> => {
  const response = await fetch(
    `http://127.0.0.1:${process.env.PORT || 3001}/api/public${path}`,
    { cache: 'no-store', signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) throw new PublicApiError(response.status);
  return response.json() as Promise<T>;
});
export function cleanCatalogParams(
  input: URLSearchParams,
  options?: { page?: number },
) {
  const params = new URLSearchParams();
  for (const [key, rawValue] of input.entries()) {
    if (key === 'store' || key === 'page') continue;
    const value = rawValue.trim();
    if (!value) continue;
    if (key === 'sort' && value === 'name') continue;
    if (key === 'inStock' && value === 'false') continue;
    params.append(key, value);
  }
  const page = options?.page;
  if (page !== undefined && page > 1) {
    params.set('page', String(page));
  } else if (page === undefined) {
    const rawPage = Number(input.get('page'));
    if (Number.isInteger(rawPage) && rawPage > 1) {
      params.set('page', String(Math.min(rawPage, 1000000)));
    }
  }
  return params;
}
export function query(search: Search, store?: string) {
  const first = (key: string) => {
    const v = search[key];
    return typeof v === 'string' ? v : Array.isArray(v) ? v[0] || '' : '';
  };
  const n = Number(first('page'));
  const page = Number.isInteger(n) && n >= 1 ? Math.min(n, 1000000) : 1;
  const sort = ['name', 'price-asc', 'price-desc', 'newest'].includes(
    first('sort'),
  )
    ? first('sort')
    : 'name';
  const q = first('q').trim().slice(0, 128);
  const city = first('city').trim().slice(0, 80);
  const category = first('category').trim().slice(0, 80);
  const inStock = first('inStock') === 'true';
  const rawSub = search.subcategory;
  const subcategories = [
    ...new Set(
      (typeof rawSub === 'string'
        ? [rawSub]
        : Array.isArray(rawSub)
          ? rawSub
          : []
      )
        .map((v) => v.trim().slice(0, 80))
        .filter(Boolean),
    ),
  ].slice(0, 20);
  const params = new URLSearchParams({
    sort,
    page: String(page),
  });
  if (q) params.set('q', q);
  if (city) params.set('city', city);
  if (category) params.set('category', category);
  if (category)
    for (const sub of subcategories) params.append('subcategory', sub);
  if (inStock) params.set('inStock', 'true');
  for (const key of ['minPrice', 'maxPrice']) {
    const v = first(key);
    if (/^\d{1,10}(\.\d{1,2})?$/.test(v))
      params.set(key, String(Math.round(Number(v) * 100)));
  }
  const minRating = first('minRating');
  if (/^[1-5](\.\d)?$/.test(minRating)) params.set('minRating', minRating);
  if (store) params.set('store', store);
  for (const [key, val] of Object.entries(search)) {
    if (key.startsWith('attr_')) {
      const v =
        typeof val === 'string' ? val : Array.isArray(val) ? val[0] || '' : '';
      if (v) params.set(key, v);
    }
  }
  return {
    params,
    page,
    city,
    minPrice: first('minPrice'),
    maxPrice: first('maxPrice'),
    minRating,
    q,
    category,
    subcategories: category ? subcategories : [],
    sort,
    inStock,
  };
}
export function formatSom(minor: number) {
  const whole = minor % 100 === 0;
  return new Intl.NumberFormat('ru-KG', {
    style: 'currency',
    currency: 'KGS',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(minor / 100);
}
export function priceDecimal(minor: number) {
  const n = BigInt(minor);
  return `${n / 100n}.${String(n % 100n).padStart(2, '0')}`;
}
export function pluralizeSubcategories(n: number): string {
  return `${n} ${pluralForm(n, 'подкатегория', 'подкатегории', 'подкатегорий')}`;
}
export function pluralizeProducts(n: number): string {
  const abs = Math.abs(n) % 100;
  const mod10 = abs % 10;
  if (abs > 10 && abs < 20) return `${n} товаров`;
  if (mod10 === 1) return `${n} товар`;
  if (mod10 >= 2 && mod10 <= 4) return `${n} товара`;
  return `${n} товаров`;
}
function pluralForm(n: number, one: string, few: string, many: string) {
  const abs = Math.abs(n) % 100;
  const mod10 = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}
export function pluralizeReviews(n: number): string {
  return `${n} ${pluralForm(n, 'отзыв', 'отзыва', 'отзывов')}`;
}
export function formatRating(value: number): string {
  return value.toFixed(1).replace('.', ',');
}
export function pluralizeStores(n: number): string {
  const abs = Math.abs(n) % 100;
  const mod10 = abs % 10;
  if (abs > 10 && abs < 20) return `${n} магазинов`;
  if (mod10 === 1) return `${n} магазин`;
  if (mod10 >= 2 && mod10 <= 4) return `${n} магазина`;
  return `${n} магазинов`;
}

export type PublicFilters = {
  locations: { city: string; district: string }[];
  categories: string[];
};
// Filter metadata is optional for navigation. A stale or malformed response
// must never take down the storefront shell with an undefined .map().
export const publicFilters = cache(async (): Promise<PublicFilters> => {
  const data = await publicApi<unknown>('/filters');
  const value =
    data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  return {
    locations: Array.isArray(value.locations)
      ? value.locations.flatMap((entry: unknown) => {
          if (!entry || typeof entry !== 'object') return [];
          const location = entry as Record<string, unknown>;
          return typeof location.city === 'string' && location.city.trim()
            ? [
                {
                  city: location.city,
                  district:
                    typeof location.district === 'string'
                      ? location.district
                      : '',
                },
              ]
            : [];
        })
      : [],
    categories: Array.isArray(value.categories)
      ? value.categories.filter(
          (entry: unknown): entry is string =>
            typeof entry === 'string' && Boolean(entry.trim()),
        )
      : [],
  };
});
/**
 * Whether a paginated catalogue page (home or a shop) actually lists
 * products. Uses the same request as components/Catalog, so React's
 * per-request cache serves it without a second API call. Pages past the last
 * one render "На этой странице товаров нет" and must stay noindex.
 */
export async function catalogPageHasProducts(search: Search, slug?: string) {
  const filter = query(search, slug);
  try {
    const products = await publicApi<Products>(
      filter.params.size ? '/products?' + filter.params : '/products',
    );
    return products.items.length > 0;
  } catch {
    return false;
  }
}
