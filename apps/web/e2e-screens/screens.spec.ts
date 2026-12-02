// Temporary: reproduces the phone register overflow/scroll report. Not part of any PR.
import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { ownerCookies } from '../e2e/owner-session';

const shop = '11111111-1111-4111-8111-111111111111';
const origin = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3001';
const out = process.env.SCREENS_DIR ?? 'screens';

const cats = [
  'Развивающие игрушки',
  'Конструкторы и наборы',
  'Мягкие игрушки',
  'Настольные игры для всей семьи',
  'Творчество',
];
const photo =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="900"><rect width="3000" height="900" fill="#d8cdb8"/><text x="900" y="200" font-size="120">Функция Непрерывная печать</text></svg>',
  );

async function report(page: Page, tag: string) {
  const info = await page.evaluate(() => {
    const vw = innerWidth;
    const wide = [...document.querySelectorAll('body *')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.right > vw + 0.5;
      })
      .slice(0, 30)
      .map((e) => {
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        return `${e.tagName}.${String(e.className).slice(0, 50)} right=${Math.round(r.right)} w=${Math.round(r.width)} disp=${cs.display} gtc=${cs.gridTemplateColumns.slice(0, 40)} minw=${cs.minWidth}`;
      });
    const grid = document.querySelector('.pos-product-grid') as HTMLElement;
    const cs = grid && getComputedStyle(grid);
    return {
      vw,
      docW: document.documentElement.scrollWidth,
      wide,
      grid: grid && {
        h: grid.clientHeight,
        sh: grid.scrollHeight,
        ov: cs.overflowY,
        disp: cs.display,
        cols: cs.gridTemplateColumns,
      },
    };
  });
  console.log(`== ${tag}\n` + JSON.stringify(info, null, 1));
}

test('phone register repro', async ({ browser, request }) => {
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
  for (const name of cats) await call('/categories', { name });
  const lines: {
    variantId: string;
    quantity: number;
    unitCostMinor: number;
  }[] = [];
  for (let i = 0; i < 24; i++) {
    const v = await call('/variants', {
      name:
        i % 3
          ? `Игрушка номер ${i}`
          : `3D ручка 3DPEN-${i} с длинным названием`,
      barcode: String(4870000000000 + Math.floor(Math.random() * 999999)),
      salePriceMinor: 80000 + i * 100,
    });
    if (v && i % 4)
      lines.push({ variantId: v.id, quantity: 5, unitCostMinor: 42000 });
  }
  await call('/receivings', { lines });
  await call('/pos/shifts', { openingCashMinor: 200000 });

  const ctx = await browser.newContext({
    baseURL: origin,
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  await page.route('**/api/shops/*/variants?*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const item of json.items ?? []) item.photoUrls = [photo];
    json.categories = cats.map((name) => ({ name, count: 5 }));
    await route.fulfill({ response, json });
  });
  await page.context().addCookies(await ownerCookies(browser));
  for (const [w, h] of [
    [360, 780],
    [412, 915],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/seller/${shop}/pos`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);
    await report(page, `pos ${w}`);
    await page.screenshot({ path: `${out}/pos-${w}-a.png` });
    const grid = page.locator('.pos-product-grid');
    await grid.hover().catch(() => {});
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(500);
    console.log(
      `scrollTop after wheel ${w}:`,
      await grid.evaluate((g) => g.scrollTop),
      'doc:',
      await page.evaluate(() => document.scrollingElement?.scrollTop),
    );
    await grid.evaluate((g) => (g.scrollTop = 0));
    const box = await grid.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    if (box)
      await cdp.send('Input.synthesizeScrollGesture', {
        x: Math.round(box.x + box.width / 2),
        y: Math.round(box.y + box.height - 20),
        yDistance: -250,
        gestureSourceType: 'touch',
      });
    await page.waitForTimeout(500);
    console.log('gesture grid', await grid.evaluate((g) => g.scrollTop));
    await grid.evaluate((g) => (g.scrollTop = 0));
    if (box) {
      const x = Math.round(box.x + box.width / 2);
      const y0 = Math.round(box.y + box.height - 20);
      const pt = (y: number) => [{ x, y, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: pt(y0),
      });
      for (let k = 1; k <= 12; k++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: pt(y0 - k * 18),
        });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    }
    await page.waitForTimeout(500);
    console.log(
      `scrollTop after touch ${w}:`,
      await grid.evaluate((g) => g.scrollTop),
    );
    await page.screenshot({ path: `${out}/pos-${w}-b.png` });
  }
  await page.setContent(
    '<div id="s" style="height:300px;overflow-y:auto"><div style="height:3000px;background:linear-gradient(#fff,#000)"></div></div>',
  );
  const cdp2 = await page.context().newCDPSession(page);
  await cdp2.send('Input.synthesizeScrollGesture', {
    x: 100,
    y: 250,
    yDistance: -200,
    gestureSourceType: 'touch',
  });
  console.log(
    'control gesture',
    await page.evaluate(() => document.getElementById('s')!.scrollTop),
  );
});
