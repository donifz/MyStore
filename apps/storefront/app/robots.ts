import type { MetadataRoute } from 'next';
import { publicBase } from '../lib/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const base = publicBase();
  return {
    rules: {
      userAgent: '*',
      // Product photos live under /api; Google must be able to fetch them for
      // merchant listings and image search. The longer Allow wins over /api.
      allow: ['/', '/api/public/stores/*/products/*/photo'],
      disallow: [
        '/seller',
        '/api',
        '/partner',
        '/favorites',
        '/cart',
        '/checkout',
        '/orders',
        '/profile',
        '/buyer',
        '/ui-kit',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
