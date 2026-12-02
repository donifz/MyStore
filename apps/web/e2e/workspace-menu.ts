import type { Page } from '@playwright/test';

// Phones fold the rarer sections into "Ещё"; desktop lists them all, grouped.
export async function openMoreIfCollapsed(page: Page) {
  const more = page
    .getByRole('navigation', { name: 'Разделы кабинета' })
    .getByText('Ещё', { exact: true });
  if (await more.isVisible()) await more.click();
}
