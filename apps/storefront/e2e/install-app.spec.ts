import { test, expect, type Page } from '@playwright/test';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const block = (page: Page) => page.locator('.sf-install');
const installButton = (page: Page) =>
  block(page).getByRole('button', { name: 'Установить приложение' });
const apkLink = (page: Page) =>
  block(page).getByRole('link', { name: 'Скачать APK для Android' });
const qrCode = (page: Page) => block(page).getByRole('img', { name: /QR-код/ });

/** Chrome's offer, reduced to what the page uses. */
function offerInstall(page: Page, outcome: 'accepted' | 'dismissed') {
  return page.evaluate((result) => {
    const event = Object.assign(
      new Event('beforeinstallprompt', { cancelable: true }),
      {
        prompt: async () => {
          const w = window as unknown as { prompts?: number };
          w.prompts = (w.prompts ?? 0) + 1;
        },
        userChoice: Promise.resolve({ outcome: result }),
      },
    );
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }, outcome);
}
const promptCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { prompts?: number }).prompts ?? 0);

for (const width of [320, 390, 768, 1440]) {
  test(`install block fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    // Computers get the QR code in place of the APK button.
    const wide = width >= 900;
    await expect(qrCode(page)).toBeVisible({ visible: wide });
    await expect(apkLink(page)).toBeVisible({ visible: !wide });
    for (const control of [
      installButton(page),
      ...(wide ? [] : [apkLink(page)]),
    ]) {
      await expect(control).toBeVisible();
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await installButton(page).click();
    await expect(block(page).getByRole('status')).not.toBeEmpty();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test('the button opens the browser install window once per offer', async ({
  page,
}) => {
  await page.goto('/');
  await expect(installButton(page)).toBeVisible();
  expect(await offerInstall(page, 'accepted')).toBe(true);
  await installButton(page).click();
  await expect(block(page).getByRole('status')).toContainText('Готово');
  expect(await promptCount(page)).toBe(1);
  await installButton(page).click();
  await expect(block(page).getByRole('status')).toContainText('меню браузера');
  expect(await promptCount(page)).toBe(1);
});

test('a declined install shows no success message', async ({ page }) => {
  await page.goto('/');
  await offerInstall(page, 'dismissed');
  await installButton(page).click();
  await expect.poll(() => promptCount(page)).toBe(1);
  await expect(block(page).getByRole('status')).toBeEmpty();
});

test('an offer made on another page still works on the home page', async ({
  page,
}) => {
  await page.goto('/shops');
  await page.waitForLoadState('networkidle');
  await offerInstall(page, 'accepted');
  await page.locator('.sf-masthead__brand').click();
  await installButton(page).click();
  await expect(block(page).getByRole('status')).toContainText('Готово');
});

test('iPhone gets steps instead of an APK', async ({ browser }) => {
  const context = await browser.newContext({
    userAgent: IPHONE,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto('/');
  await expect(apkLink(page)).toHaveCount(0);
  await installButton(page).click();
  await expect(block(page).getByRole('listitem')).toHaveCount(3);
  await expect(block(page)).toContainText('На экран „Домой“');
  await context.close();
});

test('Instagram on iPhone is sent to Safari', async ({ browser }) => {
  const context = await browser.newContext({
    userAgent: IPHONE.replace(/Version.*/, 'Mobile/15E148 Instagram 400.0'),
  });
  const page = await context.newPage();
  await page.goto('/');
  await installButton(page).click();
  await expect(block(page).getByRole('status')).toContainText('Safari');
  await context.close();
});

test('the installed app and filtered catalogue hide the block', async ({
  page,
}) => {
  await page.goto('/?q=layout');
  await expect(page.locator('#catalog .sf-product-card')).toHaveCount(4);
  await expect(block(page)).toHaveCount(0);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'standalone', { value: true }),
  );
  await page.goto('/');
  await expect(page.locator('#catalog .sf-product-card')).toHaveCount(1);
  await expect(block(page)).toHaveCount(0);
});

test('the APK link serves a real Android package', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  const href = await apkLink(page).getAttribute('href');
  const apk = await request.get(href!);
  expect(apk.ok()).toBe(true);
  const body = await apk.body();
  expect(body.subarray(0, 2).toString()).toBe('PK');
  expect(body.includes('AndroidManifest.xml')).toBe(true);
});

test('a touch tablet keeps the APK button instead of the QR code', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto('/');
  await expect(apkLink(page)).toBeVisible();
  await expect(qrCode(page)).toBeHidden();
  await context.close();
});

test('the page behind the QR code offers both ways and stays unindexed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Приложение MyStore' }),
  ).toBeVisible();
  await expect(installButton(page)).toBeInViewport();
  await expect(apkLink(page)).toBeInViewport();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    /noindex/,
  );
});

test('the page behind the QR code recognises the installed app', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'standalone', { value: true }),
  );
  await page.goto('/app');
  await expect(
    page.getByRole('heading', { level: 1, name: 'MyStore уже установлен' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'На главную' })).toHaveAttribute(
    'href',
    '/',
  );
});

test('the installed app opens the home page', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ id: '/', start_url: '/', scope: '/' });
});

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true };
const ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36';

test('scanning the QR code on Android downloads the APK once', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...PHONE, userAgent: ANDROID });
  const page = await context.newPage();
  const files: string[] = [];
  page.on('download', (file) => files.push(file.suggestedFilename()));
  const started = page.waitForEvent('download');
  await page.goto('/app');
  await started;
  await expect(block(page).getByRole('status')).toContainText(
    'Файл скачивается',
  );
  await page.reload();
  await expect(installButton(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(files).toEqual(['mystore.apk']);
  await context.close();
});

test('the home page on Android waits for a tap before downloading', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...PHONE, userAgent: ANDROID });
  const page = await context.newPage();
  const files: string[] = [];
  page.on('download', (file) => files.push(file.suggestedFilename()));
  await page.goto('/');
  await expect(apkLink(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(files).toEqual([]);
  await context.close();
});

test('scanning the QR code on an iPhone shows the steps at once', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...PHONE, userAgent: IPHONE });
  const page = await context.newPage();
  await page.goto('/app');
  await expect(block(page).getByRole('status')).toContainText(
    'На экран „Домой“',
  );
  await expect(apkLink(page)).toHaveCount(0);
  await context.close();
});
