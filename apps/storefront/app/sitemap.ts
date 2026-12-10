import type { MetadataRoute } from 'next';
import { publicApi, Page, Store, Products } from '../lib/public-api';
import { publicBase } from '../lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicBase();
  // No lastModified: the API exposes no real change date, and a sitemap where
  // every URL claims "modified now" teaches Google to ignore lastmod.

  const urls: MetadataRoute.Sitemap = [
    {
      url: `${base}/`,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${base}/catalog`,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${base}/shops`,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${base}/terms`,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${base}/privacy`,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${base}/site-map`,
      changeFrequency: 'daily',
      priority: 0.5,
    },
  ];
  const seen = new Set(urls.map((entry) => entry.url));
  const addUrl = (entry: MetadataRoute.Sitemap[number]) => {
    if (seen.has(entry.url)) return;
    seen.add(entry.url);
    urls.push(entry);
  };

  try {
    let page = 1;
    while (page <= 20) {
      const stores = await publicApi<Page<Store>>(
        `/stores?page=${page}&pageSize=100`,
      );
      for (const s of stores.items) {
        if (!s.slug) continue;
        addUrl({
          url: `${base}/shop/${encodeURIComponent(s.slug)}`,
          changeFrequency: 'daily',
          priority: 0.8,
        });
      }
      if (page * 100 >= stores.total || !stores.items.length) break;
      page++;
    }
  } catch {
    // Keep base urls on API error
  }

  try {
    let page = 1;
    while (page <= 20) {
      const products = await publicApi<Products>(
        `/products?page=${page}&pageSize=100`,
      );
      for (const p of products.items) {
        if (p.store?.slug && p.id) {
          addUrl({
            url: `${base}/shop/${encodeURIComponent(p.store.slug)}/products/${encodeURIComponent(p.id)}`,
            changeFrequency: 'weekly',
            priority: 0.7,
          });
        }
      }
      if (page * 100 >= products.total || !products.items.length) break;
      page++;
    }
  } catch {
    // Keep urls on API error
  }

  return urls;
}
