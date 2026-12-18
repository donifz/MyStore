import type { Page } from '@playwright/test';

// Phones fold the rarer sections into the side menu behind the burger next
// to the shop picker (or "Ещё" outside a shop); desktop lists them all.
export async function openMoreIfCollapsed(page: Page) {
  const burger = page.getByRole('button', { name: 'Меню разделов' });
  if (await burger.isVisible()) {
    if ((await burger.getAttribute('aria-expanded')) !== 'true')
      await burger.click();
    return;
  }
  const more = page
    .getByRole('navigation', { name: 'Разделы кабинета' })
    .getByText('Ещё', { exact: true });
  if (await more.isVisible()) await more.click();
}
