import { test, expect } from '@playwright/test';

test.describe('SEO and structured data', () => {
  test('robots.txt delivers correct directives', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('User-Agent: *');
    expect(body).toContain('Allow: /');
    expect(body).toContain('Disallow: /cart');
    expect(body).toContain('Disallow: /checkout');
    expect(body).toContain('Disallow: /orders');
    expect(body).toContain('Disallow: /buyer');
    expect(body).toContain('Allow: /api/public/stores/*/products/*/photo');
    expect(body).toContain('Sitemap:');
    expect(body).toContain('/sitemap.xml');
    expect(body).toContain('Host:');
  });

  test('sitemap.xml delivers valid sitemap with stores and products', async ({
    request,
  }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('<urlset');
    expect(body).toContain('/catalog</loc>');
    expect(body).toContain('/shops</loc>');
    expect(body).toContain('/site-map</loc>');
    expect(body).toContain('/shop/shop-a</loc>');
    expect(body).toContain(
      '/shop/shop-a/products/11111111-1111-4111-8111-111111111111</loc>',
    );
    const locs = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBeGreaterThanOrEqual(6);
    for (const loc of locs) {
      expect(loc).not.toContain('?');
    }
    expect(body).toContain('<changefreq>');
    expect(body).toContain('<priority>');
  });

  test('home page includes metadata, open graph and WebSite schema', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/MyStore/);

    const canonical = await page
      .locator('link[rel="canonical"]')
      .getAttribute('href');
    expect(canonical).toContain('/');

    const ogTitle = await page
      .locator('meta[property="og:title"]')
      .getAttribute('content');
    expect(ogTitle).toContain('MyStore');

    const ogImage = await page
      .locator('meta[property="og:image"]')
      .getAttribute('content');
    expect(ogImage).toBeTruthy();

    const twitterCard = await page
      .locator('meta[name="twitter:card"]')
      .getAttribute('content');
    expect(twitterCard).toBe('summary_large_image');

    const schemas = await page
      .locator('script[type="application/ld+json"]')
      .allInnerTexts();
    const parsed = schemas.map((s) => JSON.parse(s));

    const websiteSchema = parsed.find((s) => s['@type'] === 'WebSite');
    expect(websiteSchema).toBeTruthy();
    expect(websiteSchema?.name).toBe('MyStore');
    expect(websiteSchema?.potentialAction?.['@type']).toBe('SearchAction');

    const orgSchema = parsed.find((s) => s['@type'] === 'Organization');
    expect(orgSchema).toBeTruthy();
    expect(orgSchema?.name).toBe('MyStore');
  });

  test('parametric pages emit noindex, follow and clean canonical URLs', async ({
    page,
  }) => {
    for (const [url, expectedCanonicalSuffix] of [
      ['/?category=%D0%9F%D0%BE%D1%81%D1%83%D0%B4%D0%B0', '/'],
      ['/?sort=price-asc&page=2', '/'],
      [
        '/shop/shop-a?category=%D0%9F%D0%BE%D1%81%D1%83%D0%B4%D0%B0',
        '/shop/shop-a',
      ],
      ['/shops?city=%D0%9E%D1%88', '/shops'],
    ] as const) {
      await page.goto(url);
      const robots = await page
        .locator('meta[name="robots"]')
        .getAttribute('content');
      expect(robots).toContain('noindex');
      expect(robots).toContain('follow');

      const canonical = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(canonical).toBeTruthy();
      expect(canonical).not.toContain('?');
      expect(new URL(canonical!).pathname).toBe(expectedCanonicalSuffix);
    }
  });

  test('faceted and pagination links use nofollow and omit empty or default query params', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    // Read all links in one snapshot: hydration can re-render the list, and
    // indexing into a live locator then waits for a link that no longer exists.
    const queryLinks = await page.locator('a[href*="?"]').evaluateAll((links) =>
      links.map((link) => ({
        href: link.getAttribute('href') || '',
        rel: link.getAttribute('rel') || '',
      })),
    );
    expect(queryLinks.length).toBeGreaterThan(0);
    for (const { href, rel } of queryLinks)
      expect(rel, `Expected rel="nofollow" on ${href}`).toContain('nofollow');

    const nextHref = await page
      .getByRole('link', { name: 'Следующая страница' })
      .getAttribute('href');
    expect(nextHref).toBeTruthy();
    const nextUrl = new URL(nextHref!, 'http://127.0.0.1:43100');
    expect(nextUrl.searchParams.has('q')).toBe(false);
    expect(nextUrl.searchParams.has('city')).toBe(false);
    expect(nextUrl.searchParams.has('category')).toBe(false);
    expect(nextUrl.searchParams.has('sort')).toBe(false);
    expect(nextUrl.searchParams.get('page')).toBe('2');

    await page.goto('/shop/shop-a');
    const shopNextHref = await page
      .getByRole('link', { name: 'Следующая страница' })
      .getAttribute('href');
    expect(shopNextHref).toBe('/shop/shop-a?page=2');

    await page.goto('/shop/shop-a?page=2');
    const shopPrevHref = await page
      .getByRole('link', { name: 'Предыдущая страница' })
      .getAttribute('href');
    expect(shopPrevHref).toBe('/shop/shop-a');
  });

  test('product page includes open graph image, Product schema, clean BreadcrumbList schema and SSR HTML', async ({
    page,
    request,
  }) => {
    const productPath =
      '/shop/shop-a/products/11111111-1111-4111-8111-111111111111';

    const ssrRes = await request.get(productPath);
    expect(ssrRes.status()).toBe(200);
    const html = await ssrRes.text();
    expect(html).toContain('<h1>Керамическая чашка</h1>');
    expect(html).toContain('240');
    expect(html).toContain('В наличии');
    expect(html).toContain('Для вашего любимого кофе.');
    expect(html).toContain('Характеристики');
    expect(html).toContain('href="/shop/shop-a"');

    await page.goto(productPath);

    await expect(page).toHaveTitle(/Керамическая чашка/);

    const robots = await page
      .locator('meta[name="robots"]')
      .getAttribute('content');
    expect(robots).toContain('index');
    expect(robots).not.toContain('noindex');
    expect(robots).toContain('follow');

    const canonical = await page
      .locator('link[rel="canonical"]')
      .getAttribute('href');
    expect(canonical).toContain(productPath);
    expect(canonical).not.toContain('?');

    const ogType = await page
      .locator('meta[property="og:type"]')
      .getAttribute('content');
    expect(ogType).toBe('article');

    const ogImage = await page
      .locator('meta[property="og:image"]')
      .getAttribute('content');
    expect(ogImage).toBeTruthy();

    const schemas = await page
      .locator('script[type="application/ld+json"]')
      .allInnerTexts();
    const parsed = schemas.map((s) => JSON.parse(s));

    const productSchema = parsed.find((s) => s['@type'] === 'Product');
    expect(productSchema).toBeTruthy();
    expect(productSchema?.name).toBe('Керамическая чашка');
    expect(productSchema?.image?.length).toBeGreaterThan(0);
    expect(productSchema?.offers?.priceCurrency).toBe('KGS');
    expect(productSchema?.offers?.price).toBe('240.00');
    expect(productSchema?.offers?.availability).toBe(
      'https://schema.org/InStock',
    );
    expect(productSchema?.offers?.seller?.name).toBe('Магазин у дома');

    const breadcrumbsSchema = parsed.find(
      (s) => s['@type'] === 'BreadcrumbList',
    );
    expect(breadcrumbsSchema).toBeTruthy();
    expect(breadcrumbsSchema?.itemListElement?.length).toBeGreaterThanOrEqual(
      4,
    );
    for (const item of breadcrumbsSchema.itemListElement) {
      expect(String(item.item)).not.toContain('?');
    }
  });

  test('shop page includes Store and BreadcrumbList schemas, canonical link and SSR product links', async ({
    page,
    request,
  }) => {
    const ssrRes = await request.get('/shop/shop-a');
    expect(ssrRes.status()).toBe(200);
    const html = await ssrRes.text();
    expect(html).toContain(
      'href="/shop/shop-a/products/11111111-1111-4111-8111-111111111111"',
    );

    await page.goto('/shop/shop-a');

    await expect(page).toHaveTitle(/Магазин у дома/);

    const canonical = await page
      .locator('link[rel="canonical"]')
      .getAttribute('href');
    expect(canonical).toContain('/shop/shop-a');

    const schemas = await page
      .locator('script[type="application/ld+json"]')
      .allInnerTexts();
    const parsed = schemas.map((s) => JSON.parse(s));

    const storeSchema = parsed.find((s) => s['@type'] === 'Store');
    expect(storeSchema).toBeTruthy();
    expect(storeSchema?.name).toBe('Магазин у дома');

    const breadcrumbsSchema = parsed.find(
      (s) => s['@type'] === 'BreadcrumbList',
    );
    expect(breadcrumbsSchema).toBeTruthy();
  });

  test('HTML sitemap /site-map renders direct SSR links to stores and products', async ({
    page,
    request,
  }) => {
    const ssrRes = await request.get('/site-map');
    expect(ssrRes.status()).toBe(200);
    const html = await ssrRes.text();
    expect(html).toContain('href="/shop/shop-a"');
    expect(html).toContain(
      'href="/shop/shop-a/products/11111111-1111-4111-8111-111111111111"',
    );

    await page.goto('/site-map');
    await expect(page).toHaveTitle(/Карта сайта/);
    const robots = await page
      .locator('meta[name="robots"]')
      .getAttribute('content');
    expect(robots).toContain('index');
    expect(robots).not.toContain('noindex');
  });

  test('catalog page includes BreadcrumbList schema', async ({ page }) => {
    await page.goto('/catalog');

    await expect(page).toHaveTitle(/Каталог категорий/);

    const schemas = await page
      .locator('script[type="application/ld+json"]')
      .allInnerTexts();
    const parsed = schemas.map((s) => JSON.parse(s));

    const breadcrumbsSchema = parsed.find(
      (s) => s['@type'] === 'BreadcrumbList',
    );
    expect(breadcrumbsSchema).toBeTruthy();
  });
});
