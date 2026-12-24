import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app';
import { approveTestProduct, fixture, setup, teardown } from './helpers';

describe('buyer orders on every device and verified reviews', () => {
  let c: Awaited<ReturnType<typeof setup>>;
  let slug: string;
  let variant: string;
  let other: string;
  const origin = 'https://shop.test';
  const savedOrigins = process.env.WEB_ORIGINS;
  const http = () => c.app.getHttpServer();
  const seller = (path: string, body: object) =>
    request(http())
      .post(`/shops/${fixture.shop}/${path}`)
      .auth(c.owner, { type: 'bearer' })
      .set('Idempotency-Key', randomUUID())
      .send(body);

  async function buyer(phone: string) {
    const password = 'correct-buyer-password';
    await request(http())
      .post('/buyer/register')
      .set('Origin', origin)
      .send({ phone, name: 'Айбек', password })
      .expect(201);
    const login = await request(http())
      .post('/buyer/login')
      .set('Origin', origin)
      .send({ phone, password })
      .expect(201);
    return {
      cookie: login.headers['set-cookie'][0].split(';')[0],
      csrf: login.body.csrfToken as string,
    };
  }
  type Buyer = Awaited<ReturnType<typeof buyer>>;
  const as = (b: Buyer, path: string, body: object) =>
    request(http())
      .post(path)
      .set('Origin', origin)
      .set('Cookie', b.cookie)
      .set('X-CSRF-Token', b.csrf)
      .send(body);
  const mine = async (b: Buyer) =>
    (
      await request(http())
        .get('/buyer/orders')
        .set('Cookie', b.cookie)
        .expect(200)
    ).body.items;
  const order = () => ({
    checkoutKey: randomUUID(),
    storeSlug: slug,
    name: 'Айбек',
    phone: '+996700111222',
    fulfillment: 'pickup',
    address: '',
    comment: '',
    lines: [{ variantId: variant, quantity: 1, expectedUnitPriceMinor: 15000 }],
  });
  const place = (body: object, cookie = '') =>
    request(http())
      .post('/public/orders')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send(body);
  async function issue(id: string) {
    const shift = (
      await seller('pos/shifts', { openingCashMinor: 0 }).expect(201)
    ).body;
    await seller(`orders/${id}/status`, { status: 'confirmed' }).expect(201);
    await seller(`orders/${id}/status`, { status: 'ready' }).expect(201);
    await seller(`orders/${id}/issue`, {
      shiftId: shift.id,
      method: 'cash',
    }).expect(201);
  }

  beforeEach(async () => {
    process.env.WEB_ORIGINS = origin;
    c = await setup(createApp);
    await c.db.query('TRUNCATE buyer_accounts CASCADE');
    const [[shop]] = await c.db.query(
      "UPDATE shops SET published=true,city='Ош',phone='+996700123456' WHERE id=$1 RETURNING slug",
      [fixture.shop],
    );
    slug = shop.slug;
    const create = async (name: string) => {
      const v = (
        await seller('variants', { name, salePriceMinor: 15000 }).expect(201)
      ).body;
      await approveTestProduct(c.db, v.id);
      await seller('receivings', {
        lines: [{ variantId: v.id, quantity: 5, unitCostMinor: 8000 }],
      }).expect(201);
      return v.id;
    };
    variant = await create('Чашка');
    other = await create('Ложка');
  });
  afterEach(async () => {
    await teardown(c);
    process.env.WEB_ORIGINS = savedOrigins;
  });

  it('keeps orders private to the account and lets a guest order be claimed once', async () => {
    const a = await buyer('+996700111222');
    const b = await buyer('+996700333444');
    const own = (await place(order(), a.cookie).expect(201)).body;
    const guest = order();
    await place(guest).expect(201);

    // The same phone number alone never reveals a guest order.
    expect((await mine(a)).map((o: any) => o.id)).toEqual([own.id]);
    expect(await mine(b)).toEqual([]);

    const claim = { checkoutKeys: [guest.checkoutKey] };
    expect(
      (await as(a, '/buyer/orders/claim', claim).expect(201)).body,
    ).toEqual({ claimed: 1 });
    expect(
      (await as(b, '/buyer/orders/claim', claim).expect(201)).body,
    ).toEqual({ claimed: 0 });
    const items = await mine(a);
    expect(items).toHaveLength(2);
    expect(items[0].lines).toEqual([
      expect.objectContaining({ name: 'Чашка', quantity: 1 }),
    ]);
    expect(await mine(b)).toEqual([]);
    await request(http()).get('/buyer/orders').expect(401);
  });

  it('accepts a guest order when the buyer session is invalid', async () => {
    await place(order(), `mystore_buyer_session=${'a'.repeat(64)}`).expect(201);
  });

  it('allows a review only after the order is issued, for the bought product', async () => {
    const a = await buyer('+996700111222');
    const review = (id: string) =>
      as(a, `/public/stores/${slug}/products/${id}/reviews`, {
        operationKey: randomUUID(),
        rating: 5,
        comment: 'Хорошая',
      });
    await review(variant).expect(403);
    const placed = (await place(order(), a.cookie).expect(201)).body;
    await review(variant).expect(403);
    await issue(placed.id);
    const saved = (await review(variant).expect(201)).body;
    expect(saved.review.verifiedBuyer).toBe(true);
    await review(variant).expect(409);
    await review(other).expect(403);
    await as(a, `/public/stores/${slug}/reviews`, {
      operationKey: randomUUID(),
      rating: 4,
      comment: '',
    }).expect(201);
  });
});
