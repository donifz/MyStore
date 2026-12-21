import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app';
import { fixture, setup, teardown } from './helpers';

describe('product import', () => {
  let c: Awaited<ReturnType<typeof setup>>;
  const send = (rows: object[], key: string = randomUUID(), token = c.owner) =>
    request(c.app.getHttpServer())
      .post(`/shops/${fixture.shop}/product-import`)
      .auth(token, { type: 'bearer' })
      .set('Idempotency-Key', key)
      .send({ rows });
  const count = async (table: string) =>
    (
      await c.db.query(
        `SELECT count(*)::int n FROM ${table} WHERE shop_id=$1`,
        [fixture.shop],
      )
    )[0].n;
  beforeEach(async () => {
    c = await setup(createApp);
  });
  afterEach(async () => teardown(c));

  it('creates products, categories and opening stock once', async () => {
    const rows = [
      {
        name: 'Чашка',
        salePriceMinor: 1990,
        barcode: '0012',
        category: 'Моя посуда',
        subcategory: 'Чашки',
        quantity: 5,
        unitCostMinor: 815,
      },
      { name: 'Ложка', salePriceMinor: 500, category: 'моя ПОСУДА' },
    ];
    const key = randomUUID();
    const first = (await send(rows, key).expect(201)).body;
    expect(first).toEqual({ created: 2, received: 1, skipped: [] });
    expect((await send(rows, key).expect(201)).body).toEqual(first);
    expect(await count('variants')).toBe(2);
    expect(await count('stock_documents')).toBe(1);
    const [stock] = await c.db.query(
      "SELECT b.physical,b.stock_value_minor FROM stock_balances b JOIN variants v ON v.id=b.variant_id WHERE v.barcode='0012'",
    );
    expect([Number(stock.physical), Number(stock.stock_value_minor)]).toEqual([
      5, 4075,
    ]);
    const names = await c.db.query(
      'SELECT DISTINCT category FROM variants WHERE shop_id=$1',
      [fixture.shop],
    );
    expect(names).toEqual([{ category: 'Моя посуда' }]);
  });

  it('skips products that already exist and adds the rest', async () => {
    await send([
      { name: 'Чашка', salePriceMinor: 100, barcode: 'A1' },
      { name: 'Ложка', salePriceMinor: 100 },
    ]).expect(201);
    const result = (
      await send([
        { name: 'Другая', salePriceMinor: 100, barcode: 'A1' },
        { name: ' ложка ', salePriceMinor: 100 },
        { name: 'Ложка', salePriceMinor: 100, size: 'L' },
      ]).expect(201)
    ).body;
    expect(result).toEqual({
      created: 1,
      received: 0,
      skipped: [
        { row: 0, reason: 'barcode' },
        { row: 1, reason: 'name' },
      ],
    });
  });

  it('saves nothing from a batch that fails and checks access', async () => {
    await send([
      { name: 'Чашка', salePriceMinor: 100 },
      { name: 'Ложка', salePriceMinor: 100, quantity: 2 },
    ]).expect(400);
    // The second line overflows the document total after both were created.
    await send([
      {
        name: 'Чашка',
        salePriceMinor: 100,
        quantity: 1000000000,
        unitCostMinor: Number.MAX_SAFE_INTEGER,
      },
    ]).expect(400);
    expect(await count('variants')).toBe(0);
    await send(
      [{ name: 'Чашка', salePriceMinor: 100 }],
      randomUUID(),
      c.cashier,
    ).expect(403);
    expect(await count('variants')).toBe(0);
  });
});
