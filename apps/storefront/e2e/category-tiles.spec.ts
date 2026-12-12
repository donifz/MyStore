import { test, expect } from '@playwright/test';

test('category tiles show main categories with collage or letter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const tiles = page.locator('.sf-category-tiles');
  // Categories without products are not shown.
  await expect(tiles.locator('li')).toHaveCount(2);
  await expect(tiles).not.toContainText('Пустая категория');

  const home = tiles.getByRole('link', { name: /Товары для дома/ });
  // The first screen lists in-stock products, so the tile keeps that filter.
  await expect(home).toHaveAttribute(
    'href',
    '/?inStock=true&category=home#catalog',
  );
  await expect(home).toContainText('2 подкатегории');
  const collage = home.locator('.sf-category-collage--3');
  await expect(collage.locator('img')).toHaveCount(3);
  // With three photos the first one takes both rows.
  const [first, second] = await collage
    .locator('img')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  expect(first).toBeGreaterThan(second * 1.8);

  const toys = tiles.getByRole('link', { name: /Игрушки/ });
  const letter = toys.locator('.sf-category-letter');
  await expect(letter).toHaveText('И');
  await expect(letter).toHaveClass(/sf-category-letter--tone-[1-8]/);
  await expect(toys).not.toContainText('подкатегор');
  // No placeholder illustrations in main-category tiles.
  await expect(tiles.locator('svg')).toHaveCount(0);
});

test('a selected category shows subcategories, chips and works with JS', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page
    .locator('.sf-category-tiles')
    .getByRole('link', { name: /Товары для дома/ })
    .click();
  await expect(page).toHaveURL(/category=home/);

  const tile = page
    .locator('.sf-category-tiles')
    .getByRole('link', { name: /Товары для дома/ });
  await expect(tile).toHaveAttribute('aria-current', 'true');
  await expect(tile.locator('.sf-category-tile__check')).toBeVisible();
  // The selected round tile gets a blue ring.
  const ring = await tile
    .locator('.sf-category-tile__media')
    .evaluate((el) => getComputedStyle(el).boxShadow);
  expect(ring).toContain('rgb(29, 107, 243)');

  const sidebar = page.locator('.sf-catalog-sidebar');
  await expect(
    sidebar.getByRole('link', { name: /Все категории/ }),
  ).toBeVisible();
  await expect(sidebar.locator('.sf-sidebar-cat-current')).toHaveText(
    'Товары для дома',
  );
  const dishes = sidebar.getByRole('checkbox', { name: /Посуда/ });
  await expect(dishes).not.toBeChecked();
  await expect(
    sidebar.getByRole('checkbox', { name: /Текстиль/ }),
  ).toBeVisible();
  await expect(sidebar.locator('.sf-sidebar-subcat').first()).toContainText(
    '2',
  );
  const rowHeight = await sidebar
    .locator('.sf-sidebar-subcat')
    .first()
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(rowHeight).toBeGreaterThanOrEqual(44);

  // The category chip shows the name, not the id.
  const results = page.locator('.sf-catalog-results');
  await expect(
    results.getByRole('link', { name: 'Убрать фильтр: Товары для дома' }),
  ).toBeVisible();

  await dishes.check();
  await expect(page).toHaveURL(/subcategory=%D0%9F/);
  const subChip = results.getByRole('link', {
    name: 'Убрать фильтр: Посуда',
  });
  await expect(subChip).toBeVisible();
  await expect(
    page
      .locator('.sf-catalog-sidebar')
      .getByRole('checkbox', { name: /Посуда/ }),
  ).toBeChecked();

  await subChip.click();
  await expect(page).not.toHaveURL(/subcategory=/);
  await expect(page).toHaveURL(/category=home/);
  await expect(
    page
      .locator('.sf-catalog-sidebar')
      .getByRole('checkbox', { name: /Посуда/ }),
  ).not.toBeChecked();

  await results
    .getByRole('link', { name: 'Убрать фильтр: Товары для дома' })
    .click();
  await expect(page).not.toHaveURL(/category=/);
  await expect(
    page.locator('.sf-catalog-sidebar').getByRole('link', { name: /Игрушки/ }),
  ).toBeVisible();
});

test('subcategory filter works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  await page.goto('/?category=home#catalog');
  const sidebar = page.locator('.sf-catalog-sidebar');
  await sidebar.getByRole('checkbox', { name: /Текстиль/ }).check();
  await sidebar.getByRole('button', { name: 'Найти' }).click();
  await expect(page).toHaveURL(/category=home/);
  await expect(page).toHaveURL(/subcategory=%D0%A2/);
  await expect(
    page.getByRole('link', { name: 'Убрать фильтр: Текстиль' }),
  ).toBeVisible();
  await context.close();
});

test('selected tile is outlined on phones', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?category=home');
  const frame = page
    .locator('.sf-category-tile--active .sf-category-tile__frame')
    .first();
  await expect(frame).toBeVisible();
  const outline = await frame.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { width: cs.outlineWidth, style: cs.outlineStyle };
  });
  expect(outline).toEqual({ width: '2px', style: 'solid' });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
