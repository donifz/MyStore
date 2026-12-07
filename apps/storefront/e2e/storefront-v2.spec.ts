import { test, expect, type Page } from '@playwright/test';

// Header controls stream in behind Suspense; wait until the streamed copy
// has replaced the fallback before interacting with them.
const headerReady = async (page: Page) => {
  await expect(page.locator('.sf-city-picker')).toHaveCount(1);
  await expect(page.locator('.sf-search')).toHaveCount(1);
};

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('home shows open stores, pickup promo and store open status', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const openNow = page.getByRole('region', { name: 'Открыто сейчас' });
  await expect(openNow).toBeVisible();
  await expect(openNow).toContainText('Круглосуточный');
  await expect(openNow).toContainText('Открыто до 23:59');
  await expect(openNow).not.toContainText('Закрытый магазин');
  await expect(
    page.getByRole('link', { name: /Забрать сегодня.*Товары в наличии/ }),
  ).toHaveAttribute('href', '/?inStock=true#catalog');
  // The phone-only «open now» line is hidden on desktop.
  await expect(page.locator('.sf-home-open-line')).toBeHidden();

  const minis = page.locator('.sf-store-mini');
  await expect(minis.filter({ hasText: 'Круглосуточный' })).toContainText(
    'Открыто',
  );
  await expect(minis.filter({ hasText: 'Круглосуточный' })).toContainText(
    'Доставка',
  );
  await expect(minis.filter({ hasText: 'Закрытый магазин' })).toContainText(
    'Закрыто',
  );
  // No schedule → no invented status.
  const unknown = minis.filter({ hasText: 'Магазин у дома' });
  await expect(unknown.locator('.sf-store-mini__status')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveCount(1);
  expect(await noOverflow(page)).toBe(true);
});

test('product availability follows real stock and store hours', async ({
  page,
}) => {
  await page.goto('/?q=hours');
  const cards = page.locator('#catalog .sf-product-card');
  await expect(
    cards.filter({ hasText: 'Товар открытого магазина' }),
  ).toContainText('Забрать сегодня · отложат после заказа');
  await expect(
    cards.filter({ hasText: 'Товар закрытого магазина' }),
  ).toContainText('В наличии · магазин сейчас закрыт');

  await page.goto('/?q=layout');
  const soldOut = page
    .locator('#catalog .sf-product-card')
    .filter({ hasText: 'Пульт' });
  await expect(soldOut).toContainText('Нет в наличии');
  await expect(
    soldOut.getByRole('button', { name: 'Нет в наличии' }),
  ).toBeDisabled();
  await expect(soldOut).toHaveClass(/sf-product-card--unavailable/);
});

test('carousel has pause, counter and respects reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const carousel = page.getByRole('region', { name: 'Промо-баннеры' });
  const toggle = carousel.getByRole('button', {
    name: 'Остановить автопрокрутку',
  });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(
    carousel.getByRole('button', { name: 'Включить автопрокрутку' }),
  ).toBeVisible();
  await expect(carousel.locator('.sf-hero-controls__count')).toHaveText(
    '1 / 2',
  );
  await carousel.getByRole('button', { name: 'Следующий слайд' }).click();
  await expect(carousel.locator('.sf-hero-controls__count')).toHaveText(
    '2 / 2',
  );
  await expect(carousel.locator('[aria-live="polite"]')).toContainText(
    'Слайд 2 из 2',
  );
  for (const button of await carousel.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(
    carousel.getByRole('button', { name: 'Включить автопрокрутку' }),
  ).toBeVisible();
});

test('phone carousel is a scroll-snap strip and the open line is shown', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const track = page.locator('.sf-hero-carousel__track');
  expect(
    await track.evaluate((el) => getComputedStyle(el).scrollSnapType),
  ).toContain('x');
  await expect(page.locator('.sf-hero-slide')).toHaveCount(2);
  await expect(page.locator('.sf-hero-slide').nth(1)).toBeVisible();
  await expect(page.locator('.sf-hero-controls')).toBeHidden();
  await expect(page.locator('.sf-home-open-line')).toContainText(
    '1 магазин открыт сейчас',
  );
  const tileColumns = await page
    .locator('.sf-category-tiles')
    .evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
    );
  expect(tileColumns).toBe(4);
  expect(await noOverflow(page)).toBe(true);
});

test('search suggestions work with the keyboard and hide on API errors', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await headerReady(page);
  const input = page.getByRole('combobox', { name: 'Поиск товаров' });
  await input.fill('П');
  await expect(page.getByRole('listbox')).toBeHidden();
  await input.fill('Пос');
  const listbox = page.getByRole('listbox', { name: 'Подсказки поиска' });
  await expect(listbox).toBeVisible();
  await expect(
    listbox.getByRole('group', { name: 'Категории' }).getByRole('option'),
  ).toHaveText('Посуда');
  await expect(listbox.getByRole('group', { name: 'Товары' })).toContainText(
    'Керамическая чашка',
  );
  await input.press('ArrowDown');
  const activeId = await input.getAttribute('aria-activedescendant');
  expect(activeId).toBeTruthy();
  await expect(page.locator(`[id="${activeId}"]`)).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await input.press('Escape');
  await expect(listbox).toBeHidden();
  await input.press('ArrowDown');
  await expect(listbox).toBeVisible();
  await input.press('Enter');
  await expect(page).toHaveURL(/category=/);

  await page.goto('/');
  await headerReady(page);
  await input.fill('outage');
  await page.waitForTimeout(600);
  await expect(page.getByRole('listbox')).toBeHidden();
});

test('sort links and filter chips work without JavaScript', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/?q=layout&category=Посуда&minPrice=100');
  const sort = page.getByRole('navigation', { name: 'Сортировка' });
  await expect(sort.locator('[aria-current="true"]')).toHaveText('По названию');
  await sort.getByRole('link', { name: 'Сначала дешевле' }).click();
  let url = new URL(page.url());
  expect(url.searchParams.get('sort')).toBe('price-asc');
  expect(url.searchParams.get('q')).toBe('layout');

  await page
    .getByRole('link', { name: 'Убрать фильтр: Посуда', exact: true })
    .click();
  url = new URL(page.url());
  expect(url.searchParams.get('category')).toBeNull();
  expect(url.searchParams.get('minPrice')).toBe('100');
  expect(url.searchParams.get('sort')).toBe('price-asc');
  await expect(
    page.getByRole('link', { name: 'Сбросить всё' }),
  ).toHaveAttribute('href', '/?inStock=false#catalog');
  await context.close();
});

test('card stepper cannot exceed stock and the header shows the cart sum', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?q=layout');
  const card = page.locator('#catalog .sf-product-card').first();
  await card.getByRole('button', { name: 'В корзину', exact: true }).click();
  const plus = card.getByRole('button', { name: /Добавить ещё одну/ });
  await plus.click();
  await plus.click();
  await expect(card.locator('.sf-card-stepper')).toContainText('3 в корзине');
  await expect(
    card.getByRole('button', { name: /Больше нет в наличии/ }),
  ).toBeDisabled();
  const headerCart = page
    .locator('header')
    .getByRole('link', { name: /^Корзина: 3 шт\./ });
  await expect(headerCart).toBeVisible();
  await expect(headerCart).toContainText('720');
  const minus = card.getByRole('button', { name: /Убрать одну штуку/ });
  await minus.click();
  await minus.click();
  await minus.click();
  await expect(
    card.getByRole('button', { name: 'В корзину', exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('header').getByRole('link', { name: 'Корзина', exact: true }),
  ).toContainText('Корзина');
});

test('header city switch and orders are reachable by keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await headerReady(page);
  const city = page.locator('header .sf-city-picker summary');
  await city.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('list', { name: 'Выберите город' });
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(city).toBeFocused();
  await page.goto('/?city=%D0%9E%D1%88');
  await headerReady(page);
  await expect(city).toContainText('Ош');
  await expect(
    page.locator('header').getByRole('link', { name: 'Заказы' }),
  ).toHaveAttribute('href', '/orders');
});

test('home has no horizontal overflow and gives QA screenshots', async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.sf-hero-slide').first()).toBeVisible();
    expect(await noOverflow(page)).toBe(true);
    await page.screenshot({
      path: `test-results/storefront-2-home-${width}.png`,
      fullPage: true,
    });
  }
});
