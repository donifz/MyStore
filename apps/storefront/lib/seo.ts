import type { Metadata } from 'next';
import { Product, Store, priceDecimal } from './public-api';

export function publicBase() {
  return new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.SITE_URL ||
      process.env.RENDER_EXTERNAL_URL ||
      process.env.WEB_ORIGINS?.split(',')[0] ||
      'http://localhost:3001',
  ).origin;
}

export type SeoOptions = {
  noindex?: boolean;
  image?: string;
  type?: 'website' | 'article';
  keywords?: string[];
};

const SITE_NAME = 'MyStore';

/**
 * Page titles end with exactly one "| MyStore". Callers may pass a title with
 * or without the brand; any trailing "— MyStore" / "| MyStore" is dropped and
 * the suffix is added once. Returned as an absolute title so the root
 * layout's template cannot append the brand a second time.
 */
export function pageTitle(title: string) {
  const clean = title.replace(/\s*[—|-]\s*MyStore\s*$/u, '').trim();
  return clean ? `${clean} | ${SITE_NAME}` : SITE_NAME;
}

/**
 * Indexing rules for paginated listings (home, shop, shops). Plain pages
 * (?page=N, N > 1) are indexable and self-canonical so Google can follow the
 * product links on them; any filter, search or sort stays noindex and points
 * at the unfiltered listing.
 */
export function listingSeo(
  path: string,
  search: Record<string, string | string[] | undefined>,
) {
  const keys = Object.keys(search).filter((k) => search[k] !== undefined);
  const raw = search.page;
  const page =
    typeof raw === 'string' && /^\d{1,4}$/.test(raw) ? Number(raw) : NaN;
  if (keys.length === 0 || (keys.length === 1 && page === 1)) {
    return { path, noindex: false, page: 1 };
  }
  if (keys.length === 1 && page > 1) {
    return { path: `${path}?page=${page}`, noindex: false, page };
  }
  return { path, noindex: true, page: 1 };
}

export function metadata(
  rawTitle: string,
  description: string,
  path: string,
  noindexOrOptions: boolean | SeoOptions = false,
): Metadata {
  const options: SeoOptions =
    typeof noindexOrOptions === 'boolean'
      ? { noindex: noindexOrOptions }
      : (noindexOrOptions ?? {});

  const title = pageTitle(rawTitle);
  const url = path.startsWith('http') ? path : publicBase() + path;
  // Inline data: banners cannot be fetched by social/search crawlers.
  const imageUrl =
    options.image && !options.image.startsWith('data:')
      ? options.image.startsWith('http')
        ? options.image
        : publicBase() + options.image
      : undefined;

  return {
    title: { absolute: title },
    description,
    keywords: options.keywords,
    alternates: { canonical: url },
    robots: {
      index: !options.noindex,
      follow: true,
      googleBot: {
        index: !options.noindex,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      title,
      description,
      url,
      siteName: 'MyStore',
      locale: 'ru_KG',
      type: options.type || 'website',
      images: imageUrl
        ? [
            {
              url: imageUrl,
              alt: title,
            },
          ]
        : undefined,
    },
    twitter: {
      card: imageUrl ? 'summary_large_image' : 'summary',
      title,
      description,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}

export function productJson(v: Product) {
  const base = publicBase();
  const images = (
    v.photoUrls?.length ? v.photoUrls : v.photoUrl ? [v.photoUrl] : []
  ).map((u) => (u.startsWith('http') ? u : base + u));
  if (images.length === 0) {
    images.push(`${base}/osh-hero.webp`);
  }

  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: v.name,
    description:
      v.description?.trim() ||
      `${v.name}${v.category ? ` (${v.category})` : ''} в магазине ${v.store.name}, ${v.store.city}.`,
    category: v.category || undefined,
    sku: v.sku || v.id,
    image: images,
    brand: {
      '@type': 'Brand',
      name: v.store.name,
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'KGS',
      price: priceDecimal(v.salePriceMinor),
      itemCondition: 'https://schema.org/NewCondition',
      availability:
        v.available > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      url: publicBase() + `/shop/${v.store.slug}/products/${v.id}`,
      seller: {
        '@type': 'Organization',
        name: v.store.name,
      },
    },
  };

  if (v.ratingCount && v.ratingCount > 0 && v.ratingAverage) {
    data.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(v.ratingAverage.toFixed(1)),
      reviewCount: v.ratingCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function breadcrumbsJson(items: { name: string; url: string }[]) {
  const base = publicBase();
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url.startsWith('http') ? item.url : base + item.url,
    })),
  }).replace(/</g, '\\u003c');
}

export function storeJson(s: Store) {
  const base = publicBase();
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: s.name,
    description: s.description || `Магазин ${s.name}, ${s.city}`,
    url: `${base}/shop/${s.slug}`,
    telephone: s.phone || undefined,
    address: {
      '@type': 'PostalAddress',
      addressLocality: s.city,
      streetAddress: s.address || undefined,
      addressCountry: 'KG',
    },
  };

  if (s.ratingCount && s.ratingCount > 0 && s.ratingAverage) {
    data.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(s.ratingAverage.toFixed(1)),
      reviewCount: s.ratingCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function websiteJson() {
  const base = publicBase();
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'MyStore',
    url: base,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${base}/?q={search_term_string}#catalog`,
      },
      'query-input': 'required name=search_term_string',
    },
  }).replace(/</g, '\\u003c');
}

export function organizationJson() {
  const base = publicBase();
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'MyStore',
    url: base,
    logo: `${base}/icon-512.png`,
    description: 'Платформа и маркетплейс местных магазинов Кыргызстана.',
  }).replace(/</g, '\\u003c');
}
