import { expect, test } from '@playwright/test';

test('buyers can read the storefront in Kyrgyz and return to Russian', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/catalog');
    await expect(
      page.getByRole('button', { name: 'Кыргыз тили' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }

  await page.goto('/');
  await page.getByRole('button', { name: 'Кыргыз тили' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ky');
  await expect(
    page.locator('.sf-footer').getByRole('link', { name: 'Дүкөндөр' }),
  ).toBeVisible();

  // Navigation and texts React adds later are translated as well.
  await page
    .locator('.sf-footer')
    .getByRole('link', { name: 'Буйрутмалар' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Менин буйрутмаларым' }),
  ).toBeVisible();
  await page.goto('/cart');
  await expect(page.getByText('Себет азырынча бош')).toBeVisible();

  await page.getByRole('button', { name: 'Русский язык' }).click();
  await expect(page.getByText('В корзине пока пусто')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(errors).toEqual([]);
});
