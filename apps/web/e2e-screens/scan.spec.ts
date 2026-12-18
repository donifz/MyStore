// Temporary: screenshots of the phone scan button. Not part of any PR.
import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const shop = '11111111-1111-4111-8111-111111111111';
const out = process.env.SCREENS_DIR ?? 'screens';

test('phone scan button', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    permissions: ['camera'],
  });
  // Headless Chromium has no barcode reader: a stub keeps the camera open.
  await context.addInitScript(() => {
    (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector =
      class {
        async detect() {
          return [];
        }
      };
  });
  const page = await context.newPage();
  await page.goto('/seller/login');
  await page.getByLabel('Email').fill('owner@example.test');
  await page.getByLabel('Пароль').fill('browser-test-password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/seller/login'));
  const me = await (await page.request.get('/api/auth/me')).json();
  const headers = {
    'x-csrf-token': me.csrfToken,
    origin: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3001',
  };
  for (const [name, price, code] of [
    ['Рюкзак городской', 150000, '4600000000017'],
    ['Бутылка для воды', 35000, '4600000000024'],
  ] as const) {
    const res = await page.request.post(`/api/shops/${shop}/variants`, {
      headers: { ...headers, 'idempotency-key': randomUUID() },
      data: { name, salePriceMinor: price, barcode: code },
    });
    console.log('variant', res.status(), (await res.text()).slice(0, 200));
    const v = await res.json().catch(() => null);
    if (v?.id)
      console.log(
        'receive',
        (
          await page.request.post(`/api/shops/${shop}/receivings`, {
            headers: { ...headers, 'idempotency-key': randomUUID() },
            data: {
              lines: [{ variantId: v.id, quantity: 10, unitCostMinor: 1000 }],
            },
          })
        ).status(),
      );
  }

  await page.goto(`/seller/${shop}/products`);
  await expect(page.getByRole('link', { name: 'Скан' })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/1-products-bar.png` });

  // Tap «Скан» with no shift open: the shift dialog comes first.
  await page.getByRole('link', { name: 'Скан' }).click();
  await page.waitForURL(/\/pos$/);
  const dialog = page.getByRole('dialog').first();
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/2-shift-first.png` });
  await dialog.locator('.quick-shift-submit').click();

  // After the shift opens, the camera starts on its own.
  const camera = page.getByRole('dialog', { name: 'Сканирование камерой' });
  await expect(camera).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/3-camera.png` });
  await camera.getByRole('button', { name: 'Закрыть камеру' }).click();

  // Fill a receipt to show the pay bar under the raised button.
  const scan = page.getByLabel('Сканировать штрихкод');
  for (const code of ['4600000000017', '4600000000024', '4600000000024']) {
    await scan.fill(code);
    await scan.press('Enter');
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/4-till-paybar.png` });
  await page.screenshot({
    path: `${out}/5-till-bottom-zoom.png`,
    clip: { x: 0, y: 844 - 230, width: 390, height: 230 },
  });

  // Tap «Скан» again while on the till: the camera opens straight away.
  await page.getByRole('link', { name: 'Скан' }).click();
  await expect(camera).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/6-camera-again.png` });
  await camera.getByRole('button', { name: 'Закрыть камеру' }).click();

  // The burger next to the shop picker opens the side menu.
  await page.goto(`/seller/${shop}/products`);
  const burger = page.getByRole('button', { name: 'Меню разделов' });
  await expect(burger).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({
    path: `${out}/7-header-burger.png`,
    clip: { x: 0, y: 0, width: 390, height: 200 },
  });
  await burger.click();
  await expect(
    page
      .getByRole('navigation', { name: 'Разделы кабинета' })
      .getByRole('link', { name: 'Категории', exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/8-side-menu.png` });
  await page.keyboard.press('Escape');

  // Scroll a long page: the burger row stays pinned at the top.
  await page.goto(`/seller/${shop}/products`);
  await expect(
    page.getByRole('button', { name: 'Меню разделов' }),
  ).toBeVisible();
  const info = await page.evaluate(async () => {
    const filler = document.createElement('div');
    filler.style.height = '1600px';
    document.querySelector('.content')?.append(filler);
    window.scrollTo(0, 500);
    await new Promise((r) => setTimeout(r, 500));
    const side = document.querySelector('.workspace-shop > .sidebar')!;
    const cs = getComputedStyle(side);
    let el: Element | null = side.parentElement,
      chain: string[] = [];
    while (el) {
      const c = getComputedStyle(el);
      chain.push(
        `${el.tagName}.${el.className}: ${c.overflow}/${c.overflowY} ${c.display} h=${(el as HTMLElement).offsetHeight}`,
      );
      el = el.parentElement;
    }
    return {
      scrollY,
      docH: document.documentElement.scrollHeight,
      pos: cs.position,
      top: cs.top,
      rowTop: document
        .querySelector('.workspace-context')!
        .getBoundingClientRect().top,
      chain,
    };
  });
  console.log('pinned header info:', JSON.stringify(info));
  await page.screenshot({ path: `${out}/9-scrolled-header.png` });
});
