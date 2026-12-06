import { expect, Page, test } from '@playwright/test';

const shop = '11111111-1111-4111-8111-111111111111';

async function expectNoPageOverflow(page: Page) {
  try {
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
  } catch (error) {
    // Name the elements that stick out so a CI failure is actionable.
    const offenders = await page.evaluate(() => {
      const vw = window.innerWidth;
      const describe = (e: Element) => {
        const box = e.getBoundingClientRect();
        const style = getComputedStyle(e);
        return (
          `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 60)} ` +
          `left=${Math.round(box.left)} right=${Math.round(box.right)} ` +
          `sw=${e.scrollWidth} pos=${style.position} ox=${style.overflowX} ` +
          `"${(e.textContent ?? '').trim().slice(0, 30)}"`
        );
      };
      // Content of a closed <details> is laid out but never scrollable,
      // so it would only hide the element that really widens the page.
      const wide = [...document.querySelectorAll('body *')].filter(
        (e) =>
          e.getBoundingClientRect().right > vw + 1 &&
          !e.closest('details:not([open])'),
      );
      // Outermost offenders only: their children are listed implicitly.
      const outer = wide.filter(
        (e) => !wide.some((o) => o !== e && o.contains(e)),
      );
      return [
        `html sw=${document.documentElement.scrollWidth} body sw=${document.body.scrollWidth} vw=${vw}`,
        ...outer.slice(0, 10).map(describe),
      ];
    });
    throw new Error(
      `${page.url()} overflows at ${page.viewportSize()?.width}px:\n` +
        offenders.join('\n') +
        '\n' +
        String(error),
    );
  }
}

test('core layouts stay inside the viewport at supported widths', async ({
  page,
}) => {
  await page.goto('/seller/login');
  await page.getByLabel('Email').fill('owner@example.test');
  await page.getByLabel('Пароль').fill('browser-test-password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/seller/login'));
  await page.goto('/seller/' + shop + '/products');
  await expect(
    page.getByRole('heading', { name: 'Товары', exact: true }),
  ).toBeVisible();

  const protectedPages = [
    `/seller/${shop}/products`,
    `/seller/${shop}/products/capture`,
    `/seller/${shop}/reports`,
    `/seller/${shop}/operations`,
    '/platform/admin',
  ];

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const url of protectedPages) {
      await page.goto(url);
      await expectNoPageOverflow(page);
    }
    await page.goto('/');
    await expectNoPageOverflow(page);
    await page.goto('/shops');
    await expectNoPageOverflow(page);
  }
});

test('seller navigation highlights only the current leaf section', async ({
  page,
}) => {
  await page.goto('/seller/login');
  await page.getByLabel('Email').fill('owner@example.test');
  await page.getByLabel('Пароль').fill('browser-test-password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/seller/login'));
  await page.goto('/seller/' + shop + '/products');
  await expect(
    page.getByRole('heading', { name: 'Товары', exact: true }),
  ).toBeVisible();

  await page.goto(`/seller/${shop}/products/capture`);
  const nav = page.locator('.sidebar nav');
  const productsLink = nav.getByRole('link', { name: 'Товары', exact: true });
  await expect(page).toHaveURL(/receiving/);
  const receivingLink = nav.getByRole('link', { name: 'Приёмка', exact: true });
  await expect(receivingLink).toHaveClass(/active/);
  await expect(
    nav.getByRole('link', { name: 'Скан / фото товара', exact: true }),
  ).toHaveCount(0);
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);

  await page.goto(`/seller/${shop}/products`);
  await expect(productsLink).toHaveClass(/active/);
  await expect(productsLink).toHaveCSS('font-weight', '600');
});

test('admin heading keeps the date inside its tablet container', async ({
  page,
}) => {
  await page.setViewportSize({ width: 721, height: 900 });
  await page.goto('/seller/login');
  await page.getByLabel('Email').fill('owner@example.test');
  await page.getByLabel('Пароль').fill('browser-test-password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/seller/login'));
  await page.goto('/seller/' + shop + '/products');
  await expect(
    page.getByRole('heading', { name: 'Товары', exact: true }),
  ).toBeVisible();
  await page.goto('/platform/admin');
  await expect(
    page.getByRole('heading', {
      name: 'Администрирование MyStore',
      exact: true,
    }),
  ).toBeVisible();
  const heading = await page.locator('.admin-kit-heading').boundingBox();
  const date = await page.locator('.admin-kit-date').boundingBox();
  expect(date!.x + date!.width).toBeLessThanOrEqual(
    heading!.x + heading!.width + 1,
  );
  await expectNoPageOverflow(page);
});
