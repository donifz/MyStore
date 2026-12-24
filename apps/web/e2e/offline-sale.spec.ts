import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const shop = '11111111-1111-4111-8111-111111111111';

test('a till sells, reopens and syncs after the connection is lost', async ({
  page,
  context,
}) => {
  await page.goto('/seller/login');
  await page.getByLabel('Email').fill('owner@example.test');
  await page.getByLabel('Пароль').fill('browser-test-password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/seller/login'));

  const post = (path: string, body: object, method = 'POST') =>
    page.evaluate(
      async ([path, body, key, method]) => {
        const me = await (await fetch('/api/auth/me')).json();
        const r = await fetch(path as string, {
          method: method as string,
          headers: {
            'content-type': 'application/json',
            'x-csrf-token': me.csrfToken,
            'idempotency-key': key as string,
          },
          body: JSON.stringify(body),
        });
        return { status: r.status, body: await r.json() };
      },
      [path, body, randomUUID(), method] as const,
    );
  const name = 'Офлайн ' + randomUUID().slice(0, 6);
  const root = `/api/shops/${shop}`;
  const variant = await post(`${root}/variants`, {
    name,
    salePriceMinor: 15000,
  });
  expect(variant.status).toBe(201);
  await post(`${root}/receivings`, {
    lines: [{ variantId: variant.body.id, quantity: 5, unitCostMinor: 100 }],
  });
  // Another test may have left the owner's shift open.
  const opened = await post(`${root}/pos/shifts`, {});
  expect([201, 409]).toContain(opened.status);

  const catalogue = page.waitForResponse((r) =>
    r.url().endsWith('/pos/offline-catalog'),
  );
  await page.goto(`/seller/${shop}/pos`);
  await catalogue;
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(page.getByRole('heading', { name: /Чек/ })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await page.getByLabel('Сканировать штрихкод').first().fill(name);
  await page.locator('.pos-product-info', { hasText: name }).click();
  await page.locator('.pos-mobile-pay-btn').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Продать без связи/ })
    .click();
  const waiting = page.getByLabel('Неотправленные продажи');
  await expect(waiting).toContainText('Не отправлено продаж: 1 на 150 сом');

  await context.setOffline(false);
  await expect(waiting).toBeHidden({ timeout: 25000 });
  const stock = await page.evaluate(
    async (path) => (await fetch(path)).json(),
    `${root}/stock/${variant.body.id}`,
  );
  expect(stock.physical).toBe(4);

  // Leave the register free for the other specs.
  const shift = await page.evaluate(
    async (path) => (await fetch(path)).json(),
    `${root}/pos/shifts/current`,
  );
  const closed = await post(`${root}/pos/shifts/${shift.id}/close`, {});
  expect(closed.status).toBe(201);
});
