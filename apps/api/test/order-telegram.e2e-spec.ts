import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app';
import { setup, teardown, fixture, approveTestProduct } from './helpers';

describe('Telegram message to the shop about a new storefront order', () => {
  let c: Awaited<ReturnType<typeof setup>>, v: any, slug: string;
  let mockedFetch: jest.SpyInstance;
  const http = () => c.app.getHttpServer();
  const checkout = (body: any) =>
    request(http())
      .post('/public/orders')
      .set('origin', 'http://localhost:5173')
      .send(body);
  const input = (extra: object = {}) => ({
    checkoutKey: randomUUID(),
    storeSlug: slug,
    name: 'Айгуль <b>',
    phone: '+996 700 123456',
    fulfillment: 'delivery',
    address: 'Ош, Ленина 1',
    comment: 'Позвоните',
    lines: [{ variantId: v.id, quantity: 2, expectedUnitPriceMinor: 15000 }],
    ...extra,
  });
  const telegramCalls = () =>
    mockedFetch.mock.calls.filter((call) =>
      String(call[0]).includes('api.telegram.org'),
    );
  async function waitForCalls(n: number) {
    for (let i = 0; i < 100 && telegramCalls().length < n; i++)
      await new Promise((r) => setTimeout(r, 20));
    return telegramCalls();
  }

  beforeAll(() => {
    process.env.TELEGRAM_BOT_TOKEN =
      '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi';
    process.env.TELEGRAM_BOT_USERNAME = 'mystore_test_bot';
    process.env.PUBLIC_BASE_URL = 'https://mystore.test';
    mockedFetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => 'ok' } as any);
  });
  afterAll(() => {
    mockedFetch.mockRestore();
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_BOT_USERNAME;
    delete process.env.PUBLIC_BASE_URL;
  });
  beforeEach(async () => {
    c = await setup(createApp);
    const [[s]] = await c.db.query(
      'UPDATE shops SET published=true,delivery_enabled=true,city=$2,phone=$3 WHERE id=$1 RETURNING slug',
      [fixture.shop, 'Ош', '+996700123456'],
    );
    slug = s.slug;
    const post = (path: string, body: any) =>
      request(http())
        .post(`/shops/${fixture.shop}/${path}`)
        .auth(c.owner, { type: 'bearer' })
        .set('idempotency-key', randomUUID())
        .send(body);
    v = (
      await post('variants', { name: 'Чашка', salePriceMinor: 15000 }).expect(
        201,
      )
    ).body;
    await approveTestProduct(c.db, v.id);
    await post('receivings', {
      lines: [{ variantId: v.id, quantity: 5, unitCostMinor: 8000 }],
    }).expect(201);
    await c.db.query(
      'INSERT INTO shop_telegram_subscriptions(shop_id,chat_id) VALUES($1,$2),($1,$3)',
      [fixture.shop, 111, 222],
    );
    mockedFetch.mockClear();
  });
  afterEach(async () => teardown(c));

  it('sends shop, items, total, payment choice and buyer contact once per order', async () => {
    const body = input({ paymentMethod: 'qr' });
    const order = (await checkout(body).expect(201)).body;
    const calls = await waitForCalls(2);
    expect(calls).toHaveLength(2);
    const sent = calls.map((call) => JSON.parse(call[1].body));
    expect(sent.map((m) => m.chat_id).sort()).toEqual(['111', '222']);
    const text: string = sent[0].text;
    expect(sent[0].parse_mode).toBe('HTML');
    expect(text).toContain('Новый заказ • Test Shop');
    expect(text).toContain(order.id.slice(0, 8));
    expect(text).toContain('Айгуль &lt;b&gt;');
    expect(text).toContain('+996700123456');
    expect(text).toContain('Доставка: Ош, Ленина 1');
    expect(text).toContain('Оплата: По QR');
    expect(text).toContain('Чашка × 2');
    expect(text).toContain('Итого: 300 сом');
    expect(text).toContain('Позвоните');
    expect(text).toContain(
      `https://mystore.test/seller/${fixture.shop}/orders/${order.id}`,
    );

    // A retry of the same checkout must not message the shop again.
    mockedFetch.mockClear();
    await checkout(body).expect(201);
    await new Promise((r) => setTimeout(r, 200));
    expect(telegramCalls()).toHaveLength(0);
  });

  it('keeps the order when Telegram is down', async () => {
    mockedFetch.mockRejectedValue(new Error('network down'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const order = (await checkout(input()).expect(201)).body;
      await waitForCalls(2);
      const [row] = await c.db.query(
        'SELECT status,payment_method FROM online_orders WHERE id=$1',
        [order.id],
      );
      expect(row).toEqual({ status: 'new', payment_method: null });
      const text = JSON.parse(telegramCalls()[0][1].body).text;
      expect(text).toContain('Оплата: не указана');
    } finally {
      warn.mockRestore();
      mockedFetch.mockResolvedValue({
        ok: true,
        text: async () => 'ok',
      } as any);
    }
  });

  it('sends nothing when the shop has no linked chat', async () => {
    await c.db.query('DELETE FROM shop_telegram_subscriptions');
    await checkout(input()).expect(201);
    await new Promise((r) => setTimeout(r, 200));
    expect(telegramCalls()).toHaveLength(0);
  });
});
