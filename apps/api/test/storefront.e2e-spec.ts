import request from 'supertest';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createApp } from '../src/app';
import { setup, teardown, fixture, approveTestProduct } from './helpers';
describe('public storefront', () => {
  let c: Awaited<ReturnType<typeof setup>>;
  const profile = {
    description: 'Товары для дома',
    city: 'Ош',
    address: 'Центр',
    phone: '+996700123456',
    hours: '10:00–19:00',
    published: true,
  };
  beforeEach(async () => {
    c = await setup(createApp);
  });
  afterEach(async () => {
    await teardown(c);
  });
  const http = () => c.app.getHttpServer();
  async function publish() {
    return (
      await request(http())
        .put(`/shops/${fixture.shop}/storefront`)
        .auth(c.owner, { type: 'bearer' })
        .send(profile)
        .expect(200)
    ).body;
  }
  async function variant(name = 'Чашка%', price = 15000) {
    const item = (
      await request(http())
        .post(`/shops/${fixture.shop}/variants`)
        .auth(c.owner, { type: 'bearer' })
        .set('Idempotency-Key', randomUUID())
        .send({ name, salePriceMinor: price })
        .expect(201)
    ).body;
    await approveTestProduct(c.db, item.id);
    return item;
  }
  it('groups toy-store categories under global Toys while retaining local filters', async () => {
    await c.db.query("UPDATE shops SET shop_type='toys' WHERE id=$1", [
      fixture.shop,
    ]);
    await request(http())
      .get(`/shops/${fixture.shop}/categories`)
      .auth(c.owner, { type: 'bearer' })
      .expect(200);
    const product = (
      await request(http())
        .post(`/shops/${fixture.shop}/variants`)
        .auth(c.owner, { type: 'bearer' })
        .set('Idempotency-Key', randomUUID())
        .send({
          name: 'Робот STEM',
          salePriceMinor: 10000,
          category: 'Робототехника',
          subcategory: 'STEM-наборы',
        })
        .expect(201)
    ).body;
    await approveTestProduct(c.db, product.id);
    const shop = await publish();
    const global = await request(http())
      .get('/public/products')
      .query({ category: 'Игрушки' })
      .expect(200);
    expect(global.body.items.some((item: any) => item.id === product.id)).toBe(
      true,
    );
    expect(
      global.body.items.find((item: any) => item.id === product.id)
        .platformCategory,
    ).toBe('Игрушки');
    const local = await request(http())
      .get('/public/products')
      .query({ store: shop.slug, category: 'Робототехника' })
      .expect(200);
    expect(local.body.items.some((item: any) => item.id === product.id)).toBe(
      true,
    );
    const tiles = await request(http()).get('/public/categories').expect(200);
    const toys = tiles.body.items.find((item: any) => item.id === 'toys');
    expect(toys).toMatchObject({ name: 'Игрушки', productCount: 1 });
    expect(toys.subcategories).toEqual([
      { name: 'Робототехника', productCount: 1 },
    ]);
    expect(Array.isArray(toys.photos)).toBe(true);
    expect(tiles.body.items.every((item: any) => item.productCount > 0)).toBe(
      true,
    );
    const inOtherCity = await request(http())
      .get('/public/categories')
      .query({ city: 'Нигде' })
      .expect(200);
    expect(inOtherCity.body.items).toEqual([]);
    const byId = await request(http())
      .get('/public/products')
      .query({ category: 'toys' })
      .expect(200);
    expect(byId.body.items.map((item: any) => item.id)).toContain(product.id);
    const sub = await request(http())
      .get('/public/products')
      .query({ category: 'toys', subcategory: ['Робототехника', 'Пазлы'] })
      .expect(200);
    expect(sub.body.items.map((item: any) => item.id)).toContain(product.id);
    const otherSub = await request(http())
      .get('/public/products')
      .query({ category: 'toys', subcategory: 'Пазлы' })
      .expect(200);
    expect(otherSub.body.items).toEqual([]);
  });

  it('keeps existing shops hidden, restricts profile to owner and validates publication', async () => {
    const r = await request(http()).get('/public/stores').expect(200);
    expect(r.body.total).toBe(0);
    const own = await request(http())
      .get(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .expect(200);
    expect(own.body.published).toBe(false);
    await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.cashier, { type: 'bearer' })
      .send(profile)
      .expect(403);
    await request(http())
      .get(`/shops/${fixture.otherShop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .expect(403);
    await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...profile, phone: '' })
      .expect(400);
    const published = await publish();
    expect(published.slug).toBe(own.body.slug);
    const list = await request(http()).get('/public/stores').expect(200);
    expect(list.body.items.map((x: any) => x.slug)).toEqual([published.slug]);
  });
  it('keeps a historical slug and resolves it to the canonical address', async () => {
    const first = await publish();
    const changed = await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...profile, slug: 'canonical-home' })
      .expect(200);
    expect(changed.body.slug).toBe('canonical-home');
    await request(http())
      .get(`/public/stores/${first.slug}`)
      .expect(200)
      .expect((r) => {
        expect(r.body.slug).toBe(changed.body.slug);
        expect(r.body.historical).toBe(true);
      });
    await request(http())
      .get(`/public/stores/${changed.body.slug}`)
      .expect(200)
      .expect((r) => expect(r.body.slug).toBe('canonical-home'));
    const alias = await c.db.query(
      'SELECT shop_id,is_current FROM shop_slugs WHERE slug=$1',
      [first.slug],
    );
    expect(alias).toEqual([{ shop_id: fixture.shop, is_current: false }]);
    const restored = await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...profile, slug: first.slug })
      .expect(200);
    expect(restored.body.slug).toBe(first.slug);
  });
  it('saves an image-only banner independently from storefront profile fields', async () => {
    const shop = await publish();
    const imageDataUrl =
      'data:image/jpeg;base64,' +
      (
        await sharp({
          create: { width: 8, height: 8, channels: 3, background: '#286fcb' },
        })
          .jpeg()
          .toBuffer()
      ).toString('base64');
    const saved = await request(http())
      .put(`/shops/${fixture.shop}/storefront/banner`)
      .auth(c.owner, { type: 'bearer' })
      .send({ banner: { imageDataUrl } })
      .expect(200);
    expect(saved.body.banner.imageDataUrl).toMatch(/^data:image\/jpeg;base64,/);
    const savedProfile = await request(http())
      .get(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .expect(200);
    expect(savedProfile.body.city).toBe(profile.city);
    const publicStore = await request(http())
      .get(`/public/stores/${shop.slug}`)
      .expect(200);
    expect(publicStore.body.banner.imageDataUrl).toMatch(
      new RegExp(`^/api/public/stores/${shop.slug}/banner\\?v=[0-9a-f]{12}$`),
    );
    const bannerImage = await request(http())
      .get(publicStore.body.banner.imageDataUrl.replace(/^\/api/, ''))
      .expect(200)
      .expect('Content-Type', /image\/jpeg/)
      .expect('Cache-Control', /immutable/);
    expect(
      Buffer.compare(
        bannerImage.body,
        Buffer.from(saved.body.banner.imageDataUrl.split(',')[1], 'base64'),
      ),
    ).toBe(0);

    await request(http())
      .put(`/shops/${fixture.shop}/storefront/banner`)
      .auth(c.owner, { type: 'bearer' })
      .send({ banner: { imageDataUrl: 'data:image/jpeg;base64,invalid' } })
      .expect(400);
    const unchanged = await request(http())
      .get(`/public/stores/${shop.slug}`)
      .expect(200);
    expect(unchanged.body.banner).toEqual(publicStore.body.banner);

    await request(http())
      .put(`/shops/${fixture.shop}/storefront/banner`)
      .auth(c.owner, { type: 'bearer' })
      .send({ banner: null })
      .expect(200);
    const cleared = await request(http())
      .get(`/public/stores/${shop.slug}`)
      .expect(200);
    expect(cleared.body.banner).toBeNull();
  });
  it('serves hero slide images by versioned URL instead of inline data', async () => {
    const jpeg = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#ff6a00' },
    })
      .jpeg()
      .toBuffer();
    const dataUrl = 'data:image/jpeg;base64,' + jpeg.toString('base64');
    await c.db.query('DELETE FROM platform_hero_slides');
    const [slide] = await c.db.query(
      `INSERT INTO platform_hero_slides (title, image_url, mobile_image_url, is_active)
       VALUES ('Промо', $1, '/banners/mobile.jpg', true) RETURNING id`,
      [dataUrl],
    );
    const slides = await request(http()).get('/public/hero-slides').expect(200);
    expect(JSON.stringify(slides.body)).not.toContain('data:image');
    expect(slides.body[0].imageUrl).toMatch(
      new RegExp(
        `^/api/public/hero-slides/${slide.id}/image/desktop\\?v=[0-9a-f]{12}$`,
      ),
    );
    expect(slides.body[0].mobileImageUrl).toBe('/banners/mobile.jpg');
    const image = await request(http())
      .get(slides.body[0].imageUrl.replace(/^\/api/, ''))
      .expect(200)
      .expect('Content-Type', /image\/jpeg/)
      .expect('Cache-Control', /immutable/);
    expect(Buffer.compare(image.body, jpeg)).toBe(0);
    await request(http())
      .get(`/public/hero-slides/${slide.id}/image/mobile`)
      .expect(404);
    await request(http())
      .get(`/public/hero-slides/${slide.id}/image/other`)
      .expect(404);
    await c.db.query(
      'UPDATE platform_hero_slides SET is_active=false WHERE id=$1',
      [slide.id],
    );
    await request(http())
      .get(`/public/hero-slides/${slide.id}/image/desktop`)
      .expect(404);
    await c.db.query('DELETE FROM platform_hero_slides WHERE id=$1', [
      slide.id,
    ]);
  });
  it('normalizes and validates addresses and serializes simultaneous claims', async () => {
    await publish();
    await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...profile, slug: 'ab' })
      .expect(400);
    for (const slug of [
      'new',
      'cart',
      'checkout',
      'seller',
      'terms',
      'privacy',
      'ui-kit',
    ])
      await request(http())
        .put(`/shops/${fixture.shop}/storefront`)
        .auth(c.owner, { type: 'bearer' })
        .send({ ...profile, slug })
        .expect(400);
    const normalized = await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...profile, slug: 'My-New-Home' })
      .expect(200);
    expect(normalized.body.slug).toBe('my-new-home');

    await c.db.query(
      "INSERT INTO memberships(shop_id,user_id,role) VALUES($1,$2,'owner') ON CONFLICT DO NOTHING",
      [fixture.otherShop, fixture.owner],
    );
    const claim = (shopId: string) =>
      request(http())
        .put(`/shops/${shopId}/storefront`)
        .auth(c.owner, { type: 'bearer' })
        .send({ ...profile, slug: 'shared-address' });
    const results = await Promise.all([
      claim(fixture.shop),
      claim(fixture.otherShop),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const rejected = await c.db.query(
      "SELECT action FROM audit_log WHERE action='slug_change_rejected'",
    );
    expect(rejected).toHaveLength(1);
  });
  it('uses real inventory after receiving and selling without exposing financial data', async () => {
    const shop = await publish(),
      v = await variant();
    const receive = () =>
      request(http())
        .post(`/shops/${fixture.shop}/receivings`)
        .auth(c.owner, { type: 'bearer' })
        .set('idempotency-key', randomUUID())
        .send({
          lines: [{ variantId: v.id, quantity: 5, unitCostMinor: 8000 }],
        })
        .expect(201);
    await receive();
    await request(http())
      .post(`/shops/${fixture.shop}/sales`)
      .auth(c.owner, { type: 'bearer' })
      .set('idempotency-key', randomUUID())
      .send({
        lines: [
          { variantId: v.id, quantity: 2, expectedUnitPriceMinor: 15000 },
        ],
      })
      .expect(201);
    const r = await request(http())
      .get(`/public/stores/${shop.slug}/products/${v.id}`)
      .expect(200);
    expect(r.body).toEqual({
      id: v.id,
      size: '',
      color: '',
      sku: v.sku,
      name: 'Чашка%',
      description: '',
      category: '',
      platformCategory: '',
      attributes: {},
      ratingAverage: 0,
      ratingCount: 0,
      salePriceMinor: 15000,
      available: 3,
      variants: [
        {
          id: v.id,
          sku: v.sku,
          name: 'Чашка%',
          size: '',
          color: '',
          salePriceMinor: 15000,
          available: 3,
        },
      ],
      store: {
        slug: shop.slug,
        name: 'Test Shop',
        description: 'Товары для дома',
        city: 'Ош',
        district: '',
        shopType: 'general',
        pickupEnabled: true,
        deliveryEnabled: false,
        phone: profile.phone,
        address: 'Центр',
        hours: '10:00–19:00',
        productCount: 1,
        ratingAverage: 0,
        ratingCount: 0,
      },
    });
    expect(r.headers['cache-control']).toBe('no-store');
    await c.db.query(
      'UPDATE stock_balances SET reserved=1 WHERE variant_id=$1',
      [v.id],
    );
    const next = await request(http())
      .get(`/public/stores/${shop.slug}/products/${v.id}`)
      .expect(200);
    expect(next.body.available).toBe(2);
  });
  it('scopes products, filters literal input and sorts pages', async () => {
    const shop = await publish();
    const a = await variant('Чашка%', 20000);
    const b = await variant('Другая', 10000);
    const all = await request(http())
      .get('/public/products')
      .query({ sort: 'price-asc', pageSize: 1 })
      .expect(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items[0].salePriceMinor).toBe(10000);
    const percent = await request(http())
      .get('/public/products')
      .query({ q: '%' })
      .expect(200);
    expect(percent.body.items.map((x: any) => x.id)).toEqual([a.id]);
    const skuSearch = await request(http())
      .get('/public/products')
      .query({ q: a.sku })
      .expect(200);
    expect(skuSearch.body.total).toBe(1);
    expect(skuSearch.body.items[0].id).toBe(a.id);
    expect(skuSearch.body.items[0].sku).toBe(a.sku);
    const newest = await request(http())
      .get('/public/products')
      .query({ sort: 'newest' })
      .expect(200);
    expect(newest.body.total).toBe(2);
    expect(newest.body.items[0].id).toBe(b.id);
    expect(newest.body.items[1].id).toBe(a.id);
    const none = await request(http())
      .get('/public/products')
      .query({ inStock: 'true' })
      .expect(200);
    expect(none.body.total).toBe(0);
    const storeSearch = await request(http())
      .get('/public/products')
      .query({ q: 'Test Shop' })
      .expect(200);
    expect(storeSearch.body.total).toBe(2);
    await request(http()).get('/public/products?pageSize=101').expect(400);
    await request(http()).get('/public/products?sort=unsafe').expect(400);
    await request(http()).get('/public/stores/nonexistent').expect(404);
    await request(http())
      .get(`/public/stores/nonexistent/products/${a.id}`)
      .expect(404);
    const r = await request(http())
      .get('/public/products')
      .query({ store: shop.slug })
      .expect(200);
    expect(r.body.total).toBe(2);
  });
  it('edits public metadata and price, hides products and shops immediately', async () => {
    const shop = await publish(),
      v = await variant();
    const edit = {
      name: 'Чашка',
      salePriceMinor: 22000,
      description: 'Керамика',
      category: 'Посуда',
      published: true,
    };
    await request(http())
      .put(`/shops/${fixture.shop}/variants/${v.id}`)
      .auth(c.cashier, { type: 'bearer' })
      .send(edit)
      .expect(403);
    await request(http())
      .put(`/shops/${fixture.otherShop}/variants/${v.id}`)
      .auth(c.owner, { type: 'bearer' })
      .send(edit)
      .expect(403);
    await request(http())
      .put(`/shops/${fixture.shop}/variants/${v.id}`)
      .auth(c.owner, { type: 'bearer' })
      .send(edit)
      .expect(200);
    await approveTestProduct(c.db, v.id);
    const cat = await request(http())
      .get('/public/products?category=' + encodeURIComponent('Посуда'))
      .expect(200);
    expect(cat.body.total).toBe(1);
    expect(cat.body.categories).toEqual(['Посуда']);
    expect(cat.body.items[0].salePriceMinor).toBe(22000);
    await request(http())
      .put(`/shops/${fixture.shop}/variants/${v.id}`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...edit, published: false })
      .expect(200);
    await request(http())
      .get(`/public/stores/${shop.slug}/products/${v.id}`)
      .expect(404);
    await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...profile, published: false })
      .expect(200);
    await request(http()).get(`/public/stores/${shop.slug}`).expect(404);
  });
  it('requires actual digits in a public phone number', async () => {
    await request(http())
      .put(`/shops/${fixture.shop}/storefront`)
      .auth(c.owner, { type: 'bearer' })
      .send({ ...profile, phone: '(((((((((' })
      .expect(400);
  });
});
