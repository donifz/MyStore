import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SessionProvider } from '../auth/SessionProvider';
import ImportProductsPage from './ImportProductsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('continues after a failed batch with the same key', async () => {
  const calls: { key: string; rows: number }[] = [];
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/auth/me')
      return reply({
        userId: 'owner',
        shops: [{ id: 'shop', name: 'Магазин', role: 'owner' }],
      });
    const rows = JSON.parse(String(init!.body)).rows.length;
    calls.push({ key: (init!.headers as any)['idempotency-key'], rows });
    return calls.length === 2
      ? reply({ message: 'Down' }, 503)
      : reply({ created: rows, received: 0, skipped: [] });
  });
  render(
    <MemoryRouter initialEntries={['/seller/shop/products/import']}>
      <SessionProvider>
        <Routes>
          <Route
            path="/seller/:shopId/products/import"
            element={<ImportProductsPage />}
          />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
  const lines = Array.from({ length: 60 }, (_, i) => `Товар ${i};${i + 1}`);
  const file = new File([['Название;Цена', ...lines].join('\n')], 'товары.csv');
  // jsdom has no File.arrayBuffer in every version.
  file.arrayBuffer = async () =>
    new TextEncoder().encode(['Название;Цена', ...lines].join('\n'))
      .buffer as ArrayBuffer;
  await userEvent.upload(
    await screen.findByLabelText('Файл .xlsx или .csv'),
    file,
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Загрузить товары: 60' }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Продолжить' }),
  );
  expect(await screen.findByText('Импорт завершён')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('Добавлено: 60.');
  expect(calls.map((c) => c.rows)).toEqual([50, 10, 10]);
  expect(calls[1].key).toBe(calls[2].key);
  expect(calls[0].key).not.toBe(calls[1].key);
});
