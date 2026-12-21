import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queuedSales, queueSale, sendQueuedSales } from './sales-queue';

const sale = (key: string, second = key.charCodeAt(0) % 60) => ({
  key,
  path: '/shops/shop/pos/sales',
  body: { lines: [{ variantId: key }] },
  totalMinor: 100,
  createdAt: new Date(Date.UTC(2026, 11, 22, 0, 0, second)).toISOString(),
  lines: [{ name: 'Чашка', quantity: 1 }],
});
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
let me = 'cashier';
let sent: string[] = [];
let answer: (key: string) => Response;
beforeEach(() => {
  me = 'cashier';
  sent = [];
  answer = () => reply({ id: 'sale' }, 201);
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    if (url.endsWith('/auth/me')) return reply({ userId: me, csrfToken: 'x' });
    const key = init.headers['idempotency-key'];
    sent.push(key);
    return answer(key);
  });
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});
const keys = () => queuedSales('cashier', 'shop').map((s) => s.key);

it('sends in order with original keys and empties the queue', async () => {
  queueSale('cashier', 'shop', sale('a'));
  queueSale('cashier', 'shop', sale('b'));
  queueSale('cashier', 'shop', sale('a'));
  expect(keys()).toEqual(['a', 'b']);
  expect(await sendQueuedSales('cashier', 'shop')).toBe('done');
  expect(sent).toEqual(['a', 'b']);
  expect(keys()).toEqual([]);
});

it('stops when the network drops and keeps what was not confirmed', async () => {
  queueSale('cashier', 'shop', sale('a'));
  queueSale('cashier', 'shop', sale('b'));
  answer = (key) => {
    if (key === 'b') throw new TypeError('Failed to fetch');
    return reply({ id: 'sale' }, 201);
  };
  expect(await sendQueuedSales('cashier', 'shop')).toBe('offline');
  expect(keys()).toEqual(['b']);
  expect(queuedSales('cashier', 'shop')[0].error).toBeUndefined();
});

it('sets a refused sale aside, sends the rest, and retries on request', async () => {
  queueSale('cashier', 'shop', sale('a'));
  queueSale('cashier', 'shop', sale('b'));
  answer = (key) =>
    key === 'a'
      ? reply({ message: 'Insufficient available stock', available: 0 }, 409)
      : reply({ id: 'sale' }, 201);
  expect(await sendQueuedSales('cashier', 'shop')).toBe('done');
  expect(keys()).toEqual(['a']);
  expect(queuedSales('cashier', 'shop')[0].error).toContain('Не хватает');
  await sendQueuedSales('cashier', 'shop');
  expect(sent).toEqual(['a', 'b']);
  answer = () => reply({ id: 'sale' }, 201);
  await sendQueuedSales('cashier', 'shop', true);
  expect(keys()).toEqual([]);
});

it('never sends sales under another employee', async () => {
  queueSale('cashier', 'shop', sale('a'));
  me = 'owner';
  expect(await sendQueuedSales('cashier', 'shop')).toBe('login');
  expect(sent).toEqual([]);
  expect(keys()).toEqual(['a']);
});

it('keeps both sales when another tab has not seen the first one yet', () => {
  queueSale('cashier', 'shop', sale('a'));
  // A stale tab reads an empty queue and writes its own sale.
  const names = vi.spyOn(Object, 'keys').mockReturnValueOnce([]);
  queueSale('cashier', 'shop', sale('b'));
  names.mockRestore();
  expect(keys()).toEqual(['a', 'b']);
});
