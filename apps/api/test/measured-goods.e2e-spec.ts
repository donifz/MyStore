import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app';
import { fixture, setup, teardown } from './helpers';

describe('goods sold by weight, length and volume', () => {
  let c: Awaited<ReturnType<typeof setup>>;
  let v: any;
  let shift: string;
  const root = `/shops/${fixture.shop}`;
  const send = (method: 'post' | 'put', path: string, body: object) =>
    request(c.app.getHttpServer())
      [method](root + path)
      .auth(c.owner, { type: 'bearer' })
      .set('Idempotency-Key', randomUUID())
      .send(body);
  const get = async (path: string) =>
    (
      await request(c.app.getHttpServer())
        .get(root + path)
        .auth(c.owner, { type: 'bearer' })
        .expect(200)
    ).body;
  beforeEach(async () => {
    c = await setup(createApp);
    // 350 som/kg, bought for 200 som/kg.
    v = (
      await send('post', '/variants', {
        name: 'Сыр',
        unit: 'kg',
        salePriceMinor: 350,
      }).expect(201)
    ).body;
    await send('post', '/receivings', {
      lines: [{ variantId: v.id, quantity: 1000, unitCostMinor: 200 }],
    }).expect(201);
    shift = (
      await send('post', '/pos/shifts', { openingCashMinor: 0 }).expect(201)
    ).body.id;
  });
  afterEach(async () => teardown(c));

  it('sells, reports and returns 1.35 kg exactly', async () => {
    // Every way the till can load a product must carry the unit: without it
    // one step (10 g) would be sold as a whole piece.
    expect(v.unit).toBe('kg');
    expect((await get('/variants?page=1')).items[0].unit).toBe('kg');
    expect((await get(`/variants/${v.id}`)).unit).toBe('kg');
    expect((await get(`/variants/${v.id}/variants`))[0].unit).toBe('kg');
    expect((await get(`/variants/by-barcode?code=${v.barcode}`)).unit).toBe(
      'kg',
    );
    const sale = (
      await send('post', '/pos/sales', {
        shiftId: shift,
        method: 'cash',
        lines: [
          { variantId: v.id, quantity: 135, expectedUnitPriceMinor: 350 },
        ],
      }).expect(201)
    ).body;
    // 1.35 kg × 350 som = 472.50 som
    expect(sale.totalMinor).toBe(47250);
    expect((await get('/pos/shifts/current')).expectedCashMinor).toBe(47250);
    const stock = await get(`/stock/${v.id}`);
    expect(stock.physical).toBe(865);
    const [balance] = await c.db.query(
      'SELECT stock_value_minor FROM stock_balances WHERE variant_id=$1',
      [v.id],
    );
    expect(Number(balance.stock_value_minor)).toBe(173000);
    const detail = await get(`/pos/sales/${sale.id}`);
    expect(detail.lines[0]).toMatchObject({ unit: 'kg', quantity: 135 });
    const report = await get(`/reports/summary`);
    expect(report.physicalUnits).toBe(8.65);
    expect(report.lowStockCount).toBe(0);
    await send('post', '/pos/returns', {
      saleId: sale.id,
      refundMoney: true,
      shiftId: shift,
      method: 'cash',
      reason: 'Лишнее',
      lines: [
        {
          saleLineId: detail.lines[0].id,
          quantity: 35,
          condition: 'resellable',
        },
      ],
    }).expect(201);
    expect((await get('/pos/shifts/current')).expectedCashMinor).toBe(35000);
    expect((await get(`/stock/${v.id}`)).physical).toBe(900);
  });

  it('stays off the storefront and keeps its unit', async () => {
    await send('put', `/variants/${v.id}`, {
      name: 'Сыр',
      salePriceMinor: 360,
      description: '',
      category: '',
      published: true,
    }).expect(409);
    await send('put', `/variants/${v.id}`, {
      name: 'Сыр',
      salePriceMinor: 360,
      description: '',
      category: '',
      published: false,
    }).expect(200);
    await expect(
      c.db.query("UPDATE variants SET unit='piece' WHERE id=$1", [v.id]),
    ).rejects.toThrow('immutable');
    await send('post', '/variants', {
      name: 'Сыр',
      unit: 'pound',
      salePriceMinor: 1,
    }).expect(400);
  });

  it('counts low stock in whole kilograms', async () => {
    const low = async () => (await get('/variants?page=1&stock=low')).total;
    expect(await low()).toBe(0);
    await send('post', '/inventory/writeoffs', {
      variantId: v.id,
      quantity: 500,
      reason: 'Порча',
    }).expect(201);
    expect(await low()).toBe(1);
  });
});
