import { afterEach, expect, it, vi } from 'vitest';
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
const shop = '11111111-1111-4111-8111-111111111111';
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});
it('three scanner entries make quantity three without saving cost in cashier draft', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = url.endsWith('/me')
      ? {
          userId: 'cashier',
          email: 'cashier@test.tld',
          csrfToken: 'csrf',
          shops: [{ id: shop, name: 'Магазин', role: 'cashier' }],
        }
      : url.endsWith('/current')
        ? {
            id: 'shift',
            actorId: 'cashier',
            status: 'open',
            expectedCashMinor: 0,
          }
        : url.includes('/by-barcode')
          ? {
              id: 'v',
              name: 'Рюкзак',
              barcode: '00123',
              salePriceMinor: 15000,
              stockValueMinor: 9999,
            }
          : {};
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const scanner = await screen.findByLabelText('Сканировать штрихкод'),
    u = userEvent.setup();
  await u.type(scanner, '00123{Enter}00123{Enter}00123{Enter}');
  await vi.waitFor(() =>
    expect(
      (screen.getByLabelText('Количество Рюкзак') as HTMLInputElement).value,
    ).toBe('3'),
  );
  const raw = localStorage.getItem('mystore:draft:cashier:' + shop + ':sale')!;
  expect(raw).toContain('00123');
  expect(raw).not.toContain('stockValueMinor');
  expect(raw).not.toContain('unitCost');
});

it('allows entering discount and reason on sale line and updates total', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = url.endsWith('/me')
      ? {
          userId: 'cashier',
          email: 'cashier@test.tld',
          csrfToken: 'csrf',
          shops: [{ id: shop, name: 'Магазин', role: 'cashier' }],
        }
      : url.endsWith('/current')
        ? {
            id: 'shift',
            actorId: 'cashier',
            status: 'open',
            expectedCashMinor: 0,
          }
        : url.includes('/by-barcode')
          ? {
              id: 'v1',
              name: 'Куртка',
              barcode: '99001',
              salePriceMinor: 100000, // 1000 Som
            }
          : {};
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const scanner = await screen.findByLabelText('Сканировать штрихкод'),
    u = userEvent.setup();
  await u.type(scanner, '99001{Enter}');
  await screen.findByLabelText('Количество Куртка');

  // Discount fields open from the compact cart line
  await u.click(screen.getByRole('button', { name: 'Скидка Куртка' }));
  const discountInput = screen.getByPlaceholderText('0');
  fireEvent.change(discountInput, { target: { value: '100' } }); // 100 Som discount

  // Reason input appears
  const reasonInput = await screen.findByPlaceholderText(
    'Причина (обязательно при скидке)',
  );
  fireEvent.change(reasonInput, { target: { value: 'Сезонная акция' } });

  // Verify line discounted price, line sum, total tile and mobile paybar show 900 Som (1000 - 100), plus the big «К оплате» amount of the payment dialog
  expect(screen.getAllByText('900 сом').length).toBe(5);

  await waitFor(() => {
    const raw = localStorage.getItem('mystore:draft:cashier:' + shop + ':sale');
    expect(raw).toContain('"discountMinor":10000');
    expect(raw).toContain('Сезонная акция');
  });
});

it('disables sale when entered cash is below total and calculates the correct change', async () => {
  const sales: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.endsWith('/pos/sales') && init?.method === 'POST') {
      sales.push(url);
      return new Response(JSON.stringify({ id: 'sale-1' }));
    }
    const body = url.endsWith('/me')
      ? {
          userId: 'cashier',
          email: 'cashier@test.tld',
          csrfToken: 'csrf',
          shops: [{ id: shop, name: 'Магазин', role: 'cashier' }],
        }
      : url.endsWith('/current')
        ? {
            id: 'shift',
            actorId: 'cashier',
            status: 'open',
            expectedCashMinor: 0,
          }
        : url.includes('/by-barcode')
          ? {
              id: 'v1',
              name: 'Чайник',
              barcode: '11111',
              salePriceMinor: 150000,
            }
          : { items: [], total: 0, page: 1, pageSize: 24 };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.type(
    await screen.findByLabelText('Сканировать штрихкод'),
    '11111{Enter}',
  );
  await screen.findByLabelText('Количество Чайник');
  const cashInput = screen.getByLabelText('Получено от покупателя, сом');
  fireEvent.change(cashInput, { target: { value: '1000' } });
  const pay = screen.getByRole('button', { name: 'Провести продажу' });
  expect(pay).toHaveProperty('disabled', true);
  expect(screen.getByText('Не хватает')).toBeTruthy();
  expect(sales).toHaveLength(0);

  fireEvent.change(cashInput, { target: { value: '2000' } });
  expect(screen.getByText('Сдача')).toBeTruthy();
  expect(screen.getByText('500 сом')).toBeTruthy();
  expect(pay).toHaveProperty('disabled', false);

  await user.click(screen.getByRole('button', { name: 'Без сдачи' }));
  expect((cashInput as HTMLInputElement).value).toBe('1500');
  expect(screen.getByText('0 сом')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: '2 000' }));
  expect((cashInput as HTMLInputElement).value).toBe('2000');
  expect(screen.getByRole('button', { name: '5 000' })).toBeTruthy();
});

it('stepper changes quantity, clears the cart and shows round cash suggestions', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = url.endsWith('/me')
      ? {
          userId: 'cashier',
          email: 'cashier@test.tld',
          csrfToken: 'csrf',
          shops: [{ id: shop, name: 'Магазин', role: 'cashier' }],
        }
      : url.endsWith('/current')
        ? { id: 'shift', actorId: 'cashier', status: 'open' }
        : url.includes('/by-barcode')
          ? { id: 'v1', name: 'Молоко', barcode: '222', salePriceMinor: 4200 }
          : {
              items: [
                {
                  id: 'v1',
                  name: 'Молоко',
                  barcode: '222',
                  salePriceMinor: 4200,
                  available: 7,
                  category: 'Продукты',
                },
              ],
              total: 1,
              page: 1,
              pageSize: 24,
              categories: [{ name: 'Продукты', count: 1 }],
            };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await screen.findByRole('button', { name: 'Продукты' });
  await user.click(await screen.findByRole('button', { name: /Молоко/ }));
  const quantity = (await screen.findByLabelText(
    'Количество Молоко',
  )) as HTMLInputElement;
  expect(quantity.value).toBe('1');
  await user.click(screen.getByRole('button', { name: 'Увеличить Молоко' }));
  await vi.waitFor(() => expect(quantity.value).toBe('2'));
  // 84 сом → 100, 500, 1 000
  expect(screen.getByRole('button', { name: '100' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '1 000' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Уменьшить Молоко' }));
  await vi.waitFor(() => expect(quantity.value).toBe('1'));
  await user.click(screen.getByRole('button', { name: /Очистить/ }));
  await screen.findByText(/Корзина пуста/);
  const raw = localStorage.getItem('mystore:draft:cashier:' + shop + ':sale')!;
  expect(JSON.parse(raw).lines).toEqual([]);
});

it('supports New Receipt action and mobile payment bottom sheet', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = url.endsWith('/me')
      ? {
          userId: 'cashier',
          email: 'cashier@test.tld',
          csrfToken: 'csrf',
          shops: [{ id: shop, name: 'Юный инженер', role: 'cashier' }],
        }
      : url.endsWith('/current')
        ? { id: 'shift', actorId: 'cashier', status: 'open' }
        : url.includes('/by-barcode')
          ? {
              id: 'v1',
              name: 'Конструктор',
              barcode: '555',
              salePriceMinor: 63000,
            }
          : { items: [], total: 0, page: 1, pageSize: 24 };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  const scanner = await screen.findByLabelText('Сканировать штрихкод');
  await user.type(scanner, '555{Enter}');
  await screen.findByLabelText('Количество Конструктор');

  const payBarBtn = screen.getByRole('button', {
    name: /Оплатить — 630 сом/,
  });
  await user.click(payBarBtn);
  expect(screen.getByText('Оплата чека')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Закрыть оплату' }));

  await user.click(screen.getByRole('button', { name: /Новый чек/ }));
  await screen.findByText(/Корзина пуста/);
});

it('opens and closes a cashier shift in the POS dialog without required fields', async () => {
  const saved: unknown[] = [];
  let active = false;
  const shiftData = {
    id: '22222222-2222-4222-8222-222222222222',
    actorId: 'cashier',
    shopId: shop,
    status: 'open',
    openedAt: new Date().toISOString(),
    openingCashMinor: 0,
    expectedCashMinor: 50000,
    salesCashMinor: 35000,
    salesCardMinor: 15000,
    refundsCashMinor: 0,
    refundsCardMinor: 0,
    repaymentsCashMinor: 0,
    repaymentsCardMinor: 0,
    cashInMinor: 0,
    cashOutMinor: 0,
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.endsWith('/pos/shifts') && init?.method === 'POST') {
      saved.push(JSON.parse(String(init.body)));
      active = true;
      return new Response(JSON.stringify(shiftData), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.endsWith('/close') && init?.method === 'POST') {
      saved.push(JSON.parse(String(init.body)));
      active = false;
      return new Response(
        JSON.stringify({
          ...shiftData,
          status: 'closed',
          actualCashMinor: 48500,
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      );
    }
    const body = url.endsWith('/me')
      ? {
          userId: 'cashier',
          email: 'cashier@test.tld',
          csrfToken: 'csrf',
          shops: [{ id: shop, name: 'Магазин', role: 'cashier' }],
        }
      : url.endsWith('/current')
        ? active
          ? shiftData
          : null
        : { items: [], total: 0, page: 1, pageSize: 24 };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Открыть смену' }),
  );
  expect(screen.getByRole('dialog')).toBeTruthy();
  await user.click(
    screen.getByRole('dialog').querySelector('.quick-shift-submit')!,
  );
  await waitFor(() => expect(saved[0]).toEqual({}));
  await user.click(
    await screen.findByRole('button', { name: 'Завершить смену' }),
  );
  expect(screen.getByText('Продажи за смену')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Расход за сегодня'), {
    target: { value: '15' },
  });
  await user.click(
    screen.getByRole('dialog').querySelector('.quick-shift-submit')!,
  );
  await waitFor(() => expect(saved[1]).toEqual({ expenseMinor: 1500 }));
  await screen.findByRole('button', { name: 'Открыть смену' });
});

it('supports detailed itemized expenses with preset templates when closing shift', async () => {
  const saved: any[] = [];
  let currentShift: any = {
    id: 's-detailed',
    status: 'opened',
    openedAt: '2026-11-05T09:00:00.000Z',
    expectedCashMinor: 100000,
    salesCashMinor: 80000,
    salesCardMinor: 20000,
    refundsCashMinor: 0,
    refundsCardMinor: 0,
    actorId: 'cashier',
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') saved.push(JSON.parse(String(init.body)));
    let body: any = {};
    if (url.endsWith('/me')) {
      body = {
        userId: 'cashier',
        email: 'c@test.tld',
        csrfToken: 'csrf',
        shops: [{ id: shop, name: 'Shop', role: 'cashier' }],
      };
    } else if (url.includes('/pos/shifts/current')) {
      body = currentShift;
    } else if (url.endsWith('/close')) {
      currentShift = null;
      body = { status: 'closed' };
    }
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });

  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Завершить смену' }),
  );
  expect(screen.getByText('Продажи за смену')).toBeTruthy();

  // Click toggle for detailed expenses
  const toggleBtn = screen.getByRole('button', { name: 'Детальный расход' });
  await user.click(toggleBtn);

  // Template items are shown ("Обед", etc.)
  expect(screen.getByDisplayValue('Обед')).toBeTruthy();

  // Enter amount for "Обед"
  const lunchAmount = screen.getByLabelText(
    'Сумма для Обед',
  ) as HTMLInputElement;
  fireEvent.change(lunchAmount, { target: { value: '250' } });

  // Add a new expense item
  await user.click(screen.getByRole('button', { name: '+ Добавить статью' }));
  const rows = screen.getAllByPlaceholderText('Статья (за что)');
  const newRowReason = rows[rows.length - 1];
  fireEvent.change(newRowReason, { target: { value: 'Такси' } });
  const newRowAmount = screen.getByLabelText('Сумма для Такси');
  fireEvent.change(newRowAmount, { target: { value: '150' } });

  // Submit closing
  await user.click(
    screen.getByRole('dialog').querySelector('.quick-shift-submit')!,
  );

  await waitFor(() => {
    expect(saved.length).toBe(1);
    expect(saved[0].expenseMinor).toBe(40000); // 250 + 150 = 400 SOM = 40000 minor
    expect(saved[0].expenses).toEqual([
      { reason: 'Обед', amountMinor: 25000 },
      { reason: 'Такси', amountMinor: 15000 },
    ]);
  });
});

function stubTill(shiftOpen: () => boolean, saved: unknown[] = []) {
  const shiftData = {
    id: '33333333-3333-4333-8333-333333333333',
    actorId: 'cashier',
    shopId: shop,
    status: 'open',
    openedAt: new Date().toISOString(),
    openingCashMinor: 0,
    expectedCashMinor: 0,
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.endsWith('/pos/shifts') && init?.method === 'POST') {
      saved.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify(shiftData), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    const body = url.endsWith('/me')
      ? {
          userId: 'cashier',
          email: 'cashier@test.tld',
          csrfToken: 'csrf',
          shops: [{ id: shop, name: 'Магазин', role: 'cashier' }],
        }
      : url.endsWith('/current')
        ? shiftOpen()
          ? shiftData
          : null
        : { items: [], total: 0, page: 1, pageSize: 24 };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
}

it('the bottom-bar scan button opens the till with the camera running', async () => {
  stubTill(() => true);
  render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/seller/' + shop + '/pos', state: { scanRequest: 1 } },
      ]}
    >
      <App />
    </MemoryRouter>,
  );
  expect(
    await screen.findByRole('dialog', { name: 'Сканирование камерой' }),
  ).toBeTruthy();
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Закрыть камеру' }));
  expect(
    screen.queryByRole('dialog', { name: 'Сканирование камерой' }),
  ).toBeNull();
});

it('the scan button opens the shift first when none is open, then the camera', async () => {
  let open = false;
  const saved: unknown[] = [];
  stubTill(() => open, saved);
  render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/seller/' + shop + '/pos', state: { scanRequest: 1 } },
      ]}
    >
      <App />
    </MemoryRouter>,
  );
  const dialog = await screen.findByRole('dialog');
  expect(
    screen.queryByRole('dialog', { name: 'Сканирование камерой' }),
  ).toBeNull();
  open = true;
  await userEvent.setup().click(dialog.querySelector('.quick-shift-submit')!);
  await waitFor(() => expect(saved[0]).toEqual({}));
  expect(
    await screen.findByRole('dialog', { name: 'Сканирование камерой' }),
  ).toBeTruthy();
});

it('a plain visit to the till does not start the camera', async () => {
  stubTill(() => true);
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole('button', { name: 'Завершить смену' });
  expect(
    screen.queryByRole('dialog', { name: 'Сканирование камерой' }),
  ).toBeNull();
});

function stubCatalog(role: string, known: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) => {
    let status = 200,
      body: unknown = {};
    if (url.endsWith('/me'))
      body = {
        userId: 'u1',
        email: 'u1@test.tld',
        csrfToken: 'csrf',
        shops: [{ id: shop, name: 'Магазин', role }],
      };
    else if (url.endsWith('/current'))
      body = {
        id: 'shift',
        actorId: 'u1',
        status: 'open',
        expectedCashMinor: 0,
      };
    else if (url.includes('/by-barcode')) {
      const code = new URL(url, 'http://x').searchParams.get('code')!;
      if (known[code]) body = known[code];
      else {
        status = 404;
        body = { message: 'missing' };
      }
    } else if (url.includes('/variants?'))
      body = { items: [], total: 0, page: 1, pageSize: 24 };
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

it('a scanned product goes into the receipt, which opens and shows it', async () => {
  stubCatalog('cashier', {
    '4600001': {
      id: 'tea',
      name: 'Чай зелёный',
      barcode: '4600001',
      salePriceMinor: 25000,
    },
  });
  const { container } = render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const scanner = await screen.findByLabelText('Сканировать штрихкод');
  expect(container.querySelector('.pos-page.mobile-cart-open')).toBeNull();
  await userEvent.setup().type(scanner, '4600001{Enter}');
  const added = await screen.findByText('Добавлено в чек');
  expect(added.closest('.pos-just-added')!.textContent).toContain(
    'Чай зелёный',
  );
  expect(
    (screen.getByLabelText('Количество Чай зелёный') as HTMLInputElement).value,
  ).toBe('1');
  expect(container.querySelector('.pos-page.mobile-cart-open')).toBeTruthy();
  expect(container.querySelector('.pos-cart-line.just-added')).toBeTruthy();
});

it('an unknown barcode offers to create the product with that code', async () => {
  stubCatalog('owner', {});
  const { container } = render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const u = userEvent.setup();
  await u.type(
    await screen.findByLabelText('Сканировать штрихкод'),
    '7770001{Enter}',
  );
  expect(await screen.findByText('Товара нет в каталоге')).toBeTruthy();
  expect(screen.queryByText(/Неизвестный штрихкод/)).toBeNull();
  expect(container.querySelector('.pos-page.mobile-cart-open')).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Создать товар' }));
  const form = await screen.findByRole('form', {
    name: 'Новый товар в приёмке',
  });
  expect(
    (within(form).getByDisplayValue('7770001') as HTMLInputElement).readOnly,
  ).toBe(true);
  expect(
    screen.getByRole('link', {
      name: /Вернуться в кассу и добавить товар в чек/,
    }),
  ).toBeTruthy();
});

it('a cashier sees the unknown code but no create button', async () => {
  stubCatalog('cashier', {});
  render(
    <MemoryRouter initialEntries={['/seller/' + shop + '/pos']}>
      <App />
    </MemoryRouter>,
  );
  const u = userEvent.setup();
  await u.type(
    await screen.findByLabelText('Сканировать штрихкод'),
    '7770001{Enter}',
  );
  expect(
    await screen.findByText(/Создать товар может владелец или администратор/),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Создать товар' })).toBeNull();
  await u.click(screen.getByRole('button', { name: 'Закрыть' }));
  expect(screen.queryByText('Товара нет в каталоге')).toBeNull();
});

it('coming back from product creation scans the new product into the receipt', async () => {
  stubCatalog('owner', {
    '7770001': {
      id: 'new',
      name: 'Новый товар',
      barcode: '7770001',
      salePriceMinor: 5000,
    },
  });
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/seller/' + shop + '/pos',
          state: { scanCode: '7770001' },
        },
      ]}
    >
      <App />
    </MemoryRouter>,
  );
  expect(await screen.findByLabelText('Количество Новый товар')).toBeTruthy();
});
