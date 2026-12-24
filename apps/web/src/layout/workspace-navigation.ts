import { hasShopPermission, type Me, type Shop, type Role } from '../api/types';
export type PlatformSection =
  | 'overview'
  | 'applications'
  | 'products'
  | 'banners'
  | 'audit'
  | 'financial-access';
export type WorkspaceContext =
  | { kind: 'platform' }
  | { kind: 'shop'; shop: Shop }
  | { kind: 'shops' }
  | { kind: 'empty' }
  | { kind: 'forbidden' };
export type WorkspaceMenuItem = {
  label: string;
  href: string;
  active: boolean;
  // 'scan' is the raised button in the middle of the phone bar: it opens the
  // till with the camera scanner already running.
  kind?: 'scan';
};
export type WorkspaceMenuGroup = {
  label: string;
  items: WorkspaceMenuItem[];
};
const all: Role[] = ['owner', 'manager', 'cashier'],
  catalog: Role[] = ['owner', 'manager'];
const sections: PlatformSection[] = [
  'overview',
  'applications',
  'products',
  'banners',
  'audit',
  'financial-access',
];
const shopRoutes: { pattern: RegExp; roles: Role[] }[] = [
  {
    pattern:
      /^(?:pos|shift|terminal|labels|print-station|operations|customers|debts)$/,
    roles: all,
  },
  { pattern: /^orders(?:\/[^/]+)?$/, roles: all },
  { pattern: /^sales(?:\/[^/]+)?$/, roles: all },
  { pattern: /^products$/, roles: all },
  { pattern: /^products\/(?:new|import|capture|[^/]+\/edit)$/, roles: catalog },
  { pattern: /^(?:categories|receiving|inventory)$/, roles: catalog },
  { pattern: /^(?:staff|storefront|platform-access)$/, roles: ['owner'] },
];
export function shopStart(shop: Shop) {
  return `/seller/${shop.id}/${shop.role === 'cashier' ? 'pos' : 'products'}`;
}
export function workspaceStart(me: Me) {
  return me.platformAdmin
    ? '/platform/admin'
    : me.shops.length === 1
      ? shopStart(me.shops[0])
      : '/seller?view=shops';
}
export function platformSection(search: string): PlatformSection {
  const section = new URLSearchParams(search).get('section');
  return sections.includes(section as PlatformSection)
    ? (section as PlatformSection)
    : 'overview';
}
export function workspaceContext(
  me: Me,
  pathname: string,
  _search: string,
): WorkspaceContext {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/platform/admin')
    return me.platformAdmin ? { kind: 'platform' } : { kind: 'forbidden' };
  if (path === '/seller')
    return me.shops.length ? { kind: 'shops' } : { kind: 'empty' };
  const match = path.match(/^\/seller\/([^/]+)(?:\/(.*))?$/);
  const shop = me.shops.find((s) => s.id === match?.[1]);
  if (!shop) return { kind: 'forbidden' };
  if (
    !match?.[2] ||
    (match[2] === 'reports' && hasShopPermission(shop, 'reports')) ||
    (/^sales\/[^/]+\/return$/.test(match[2]) &&
      hasShopPermission(shop, 'return')) ||
    shopRoutes.some(
      (r) => r.pattern.test(match[2]) && r.roles.includes(shop.role),
    )
  )
    return { kind: 'shop', shop };
  return { kind: 'forbidden' };
}
export function workspaceReturn(me: Me, from: unknown): string | null {
  if (
    typeof from !== 'string' ||
    !from.startsWith('/') ||
    /[\u0000-\u0020\\]/.test(from)
  )
    return null;
  try {
    const url = new URL(from, 'https://workspace.invalid');
    if (
      url.origin !== 'https://workspace.invalid' ||
      workspaceContext(me, url.pathname, url.search).kind === 'forbidden'
    )
      return null;
    if (url.pathname === '/seller' && url.hash === '#partner-shops')
      return me.shops.length > 1 ? '/seller?view=shops' : workspaceStart(me);
    if (
      url.pathname === '/seller' &&
      new URLSearchParams(url.search).get('view') !== 'shops'
    )
      return workspaceStart(me);
    const context = workspaceContext(me, url.pathname, url.search);
    if (
      context.kind === 'shop' &&
      url.pathname.replace(/\/$/, '') === `/seller/${context.shop.id}`
    )
      return shopStart(context.shop);
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}
export function workspaceMenu(
  context: WorkspaceContext,
  pathname: string,
  search: string,
): WorkspaceMenuGroup[] {
  if (context.kind === 'forbidden') return [];
  if (context.kind === 'platform')
    return [
      {
        label: 'Платформа',
        items: sections.map((section, i) => ({
          label: [
            'Обзор',
            'Партнёры',
            'Модерация товаров',
            'Баннеры витрины',
            'Аудит',
            'Финансовый доступ',
          ][i],
          href: `/platform/admin?section=${section}`,
          active: platformSection(search) === section,
        })),
      },
    ];
  if (context.kind !== 'shop')
    return [
      {
        label: 'Кабинет',
        items: [
          {
            label: context.kind === 'empty' ? 'Доступ' : 'Мои магазины',
            href: '/seller?view=shops',
            active: true,
          },
        ],
      },
    ];
  const { shop } = context,
    base = `/seller/${shop.id}`;
  const relative = pathname.slice(base.length + 1).replace(/\/$/, '');
  const item = (label: string, route: string, pattern: RegExp) => ({
    label,
    href: route ? `${base}/${route}` : base,
    active: pattern.test(relative),
  });
  // Phones: five buttons with the scan button in the middle — Главная,
  // Касса, Скан, then Приёмка (Смена for cashiers, who have no Приёмка) and
  // Товары. Everything else sits in the side menu behind the burger.
  const cashier = shop.role === 'cashier';
  const shift = item('Смена', 'shift', /^shift$/);
  const primary: WorkspaceMenuItem[] = [
    item('Главная', '', /^$/),
    item('Касса', 'pos', /^pos$/),
    { label: 'Скан', href: `${base}/pos`, active: false, kind: 'scan' },
    cashier ? shift : item('Приёмка', 'receiving', /^receiving$/),
    item(
      'Товары',
      'products',
      /^products(?:\/(?:new|import|capture|[^/]+\/edit))?$/,
    ),
  ];
  const more = [
    ...(cashier ? [] : [shift]),
    item('Терминал и ККМ', 'terminal', /^terminal$/),
    item('Клиенты и долги', 'customers', /^(?:customers|debts)$/),
    item(
      hasShopPermission(shop, 'return') ? 'Продажи и возвраты' : 'Продажи',
      'sales',
      /^sales(?:\/.*)?$/,
    ),
    item('Заказы', 'orders', /^orders(?:\/.*)?$/),
    item('Печать этикеток', 'labels', /^labels$/),
    item('Станция печати', 'print-station', /^print-station$/),
    ...(hasShopPermission(shop, 'reports')
      ? [item('Отчёты', 'reports', /^reports$/)]
      : []),
    ...(shop.role !== 'cashier'
      ? [
          item('Категории', 'categories', /^categories$/),
          item('Инвентаризация', 'inventory', /^inventory$/),
        ]
      : []),
    ...(shop.role === 'owner'
      ? [
          item('Витрина', 'storefront', /^storefront$/),
          item('Сотрудники', 'staff', /^staff$/),
          item('Telegram-бот', 'operations', /^operations$/),
        ]
      : []),
  ];
  return [
    { label: 'Основное', items: primary },
    { label: 'Ещё', items: more },
  ];
}

// Desktop sidebar as drawn in the «MyStore — редизайн кассы» mockup: Главная,
// then Касса / Товары / Магазин. Settings pages share one «Настройки» entry
// and are switched with settingsTabs() inside the page.
const settingsPattern =
  /^(?:staff|terminal|storefront|categories|operations|platform-access)$/;
export function desktopShopMenu(
  shop: Shop,
  pathname: string,
): WorkspaceMenuGroup[] {
  const base = `/seller/${shop.id}`;
  const relative = pathname.slice(base.length + 1).replace(/\/$/, '');
  const item = (label: string, route: string, pattern: RegExp) => ({
    label,
    href: route ? `${base}/${route}` : base,
    active: pattern.test(relative),
  });
  const notCashier = shop.role !== 'cashier';
  const groups: WorkspaceMenuGroup[] = [
    { label: '', items: [item('Главная', '', /^$/)] },
    {
      label: 'Касса',
      items: [
        item('Продажа', 'pos', /^pos$/),
        item('Смена', 'shift', /^shift$/),
        item(
          hasShopPermission(shop, 'return') ? 'Продажи и возвраты' : 'Продажи',
          'sales',
          /^sales(?:\/.*)?$/,
        ),
        item('Долги', 'debts', /^debts$/),
      ],
    },
    {
      label: 'Товары',
      items: [
        item(
          'Товары',
          'products',
          /^products(?:\/(?:new|import|capture|[^/]+\/edit))?$/,
        ),
        ...(notCashier
          ? [
              item('Приёмка', 'receiving', /^receiving$/),
              item('Инвентаризация', 'inventory', /^inventory$/),
            ]
          : []),
        item('Этикетки', 'labels', /^labels$/),
      ],
    },
    {
      label: 'Магазин',
      items: [
        ...(hasShopPermission(shop, 'reports')
          ? [item('Отчёты', 'reports', /^reports$/)]
          : []),
        item('Заказы', 'orders', /^orders(?:\/.*)?$/),
        item('Клиенты', 'customers', /^customers$/),
        item('Станция печати', 'print-station', /^print-station$/),
        item(
          'Настройки',
          shop.role === 'owner' ? 'staff' : 'terminal',
          settingsPattern,
        ),
      ],
    },
  ];
  return groups;
}

export function settingsTabs(shop: Shop, pathname: string) {
  const base = `/seller/${shop.id}`;
  const relative = pathname.slice(base.length + 1).replace(/\/$/, '');
  if (!settingsPattern.test(relative)) return [];
  const owner = shop.role === 'owner';
  const tabs = [
    ...(owner ? [{ label: 'Сотрудники', route: 'staff' }] : []),
    { label: 'Терминал и ККМ', route: 'terminal' },
    ...(owner ? [{ label: 'Витрина', route: 'storefront' }] : []),
    ...(shop.role !== 'cashier'
      ? [{ label: 'Категории', route: 'categories' }]
      : []),
    { label: 'Журнал операций', route: 'operations' },
  ];
  return tabs.map((tab) => ({
    label: tab.label,
    href: `${base}/${tab.route}`,
    active: relative === tab.route,
  }));
}
