// Temporary: captures screenshots of the redesign for review. Not part of the PR.
import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { ownerCookies } from '../e2e/owner-session';

const shop = '11111111-1111-4111-8111-111111111111';
const origin = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3001';
const out = process.env.SCREENS_DIR ?? 'screens';

const products: [string, number, number, number][] = [
  ['Молоко 3,2% 1 л', 9500, 7200, 42],
  ['Хлеб Бородинский', 5500, 4200, 18],
  ['Кофе арабика 250 г', 64000, 44000, 7],
  ['Яйца С1, 10 шт', 16000, 12800, 30],
  ['Чай зелёный 100 г', 21000, 15000, 12],
  ['Вода газированная 1,5 л', 4500, 3000, 64],
  ['Керамическая чашка', 39000, 24000, 3],
  ['Масло сливочное 82%', 26000, 20500, 2],
  ['Рис Девзира 1 кг', 23000, 16000, 25],
  ['Печенье овсяное', 8500, 6000, 33],
];

async function shot(page: Page, name: string, fullPage = false) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage });
}

test('capture redesign screens', async ({ page, browser, request }) => {
  test.setTimeout(180000);
  const login = await request.post(origin + '/api/auth/login', {
    data: { email: 'owner@example.test', password: 'browser-test-password' },
  });
  expect(login.ok()).toBe(true);
  const token = (await login.json()).token as string;
  const auth = { authorization: `Bearer ${token}` };
  const call = async (path: string, data: unknown) => {
    const r = await request.post(origin + '/api/shops/' + shop + path, {
      headers: { ...auth, 'idempotency-key': randomUUID() },
      data,
    });
    if (!r.ok()) console.log(path, r.status(), await r.text());
    return r.ok() ? r.json() : null;
  };
  const lines: {
    variantId: string;
    quantity: number;
    unitCostMinor: number;
  }[] = [];
  for (const [name, price, cost, qty] of products) {
    const v = await call('/variants', {
      name,
      barcode: String(4870000000000 + Math.floor(Math.random() * 999999)),
      salePriceMinor: price,
    });
    if (v) lines.push({ variantId: v.id, quantity: qty, unitCostMinor: cost });
  }
  await call('/receivings', { lines });
  await call('/pos/shifts', { openingCashMinor: 200000 });
  for (const [i, q] of [
    [0, 3],
    [2, 1],
    [5, 6],
    [1, 2],
  ] as const)
    if (lines[i])
      await call('/sales', {
        lines: [
          {
            variantId: lines[i].variantId,
            quantity: q,
            expectedUnitPriceMinor: products[i][1],
          },
        ],
      });

  await page.context().addCookies(await ownerCookies(browser));
  for (const [w, h, tag] of [
    [1440, 900, 'desktop'],
    [390, 844, 'phone'],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/seller/${shop}/pos`);
    await page.waitForLoadState('networkidle');
    await shot(page, `${tag}-01-pos-empty`);
    const cards = page.locator('.pos-product-card:not(:disabled)');
    for (const i of [0, 0, 2, 5])
      await cards
        .nth(i)
        .click()
        .catch(() => {});
    await shot(page, `${tag}-02-pos-cart`);
    const next =
      tag === 'phone'
        ? page.getByRole('button', { name: 'Показать чек' })
        : page.getByRole('button', { name: /Оплатить —/ });
    await next.click().catch(() => {});
    await shot(page, `${tag}-02b-pos-next`);
    await page.keyboard.press('Escape');
    for (const [path, name] of [
      ['', '03-home'],
      ['products', '04-products'],
      ['receiving', '05-receiving'],
      ['shift', '06-shift'],
      ['sales', '07-sales'],
      ['reports', '08-reports'],
      ['customers', '09-customers'],
      ['orders', '10-orders'],
      ['staff', '11-staff'],
    ]) {
      await page.goto(`/seller/${shop}/${path}`);
      await page.waitForLoadState('networkidle');
      await shot(page, `${tag}-${name}`);
      if (name === '08-reports') {
        await page.getByRole('button', { name: 'Месяц' }).click();
        await page.waitForLoadState('networkidle');
        await shot(page, `${tag}-08b-reports-month-full`, true);
      }
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(`/seller/${shop}/reports`);
  await page.waitForLoadState('networkidle');
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5)
      .slice(0, 25)
      .map(
        (e) =>
          `${e.tagName}.${String(e.className).slice(0, 60)} right=${Math.round(e.getBoundingClientRect().right)} w=${Math.round(e.getBoundingClientRect().width)}`,
      ),
  );
  console.log('OVERFLOW 320 reports:\n' + wide.join('\n'));
  await shot(page, 'phone320-reports', true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/platform/admin');
  await page.waitForLoadState('networkidle');
  await shot(page, 'desktop-12-platform');
});
