import { formatSom, type Product, type Store } from './public-api';

/**
 * Search-oriented titles and descriptions for store and product pages.
 * Buyers search "<что> купить в <городе>" and "магазин <чего> <город>", so
 * both words go into the title; the brand suffix is added by pageTitle().
 */

const CITY_IN: Record<string, string> = {
  Ош: 'Оше',
  Бишкек: 'Бишкеке',
  'Джалал-Абад': 'Джалал-Абаде',
  Каракол: 'Караколе',
  Нарын: 'Нарыне',
  Талас: 'Таласе',
  Баткен: 'Баткене',
  Токмок: 'Токмоке',
  'Кара-Балта': 'Кара-Балте',
  'Кара-Суу': 'Кара-Суу',
  Узген: 'Узгене',
  Кант: 'Канте',
  'Чолпон-Ата': 'Чолпон-Ате',
  'Кызыл-Кия': 'Кызыл-Кие',
  Сулюкта: 'Сулюкте',
  'Майлуу-Суу': 'Майлуу-Суу',
  'Таш-Кумыр': 'Таш-Кумыре',
  Балыкчы: 'Балыкчы',
  Ноокат: 'Ноокате',
  Араван: 'Араване',
};

/** "в Оше"; unknown cities fall back to "в г. X" so the phrase stays correct. */
export function inCity(city?: string) {
  const name = city?.trim();
  if (!name) return '';
  return CITY_IN[name] ? `в ${CITY_IN[name]}` : `в г. ${name}`;
}

const SHOP_KIND: Record<string, string> = {
  toys: 'магазин игрушек',
  grocery: 'продуктовый магазин',
  fashion: 'магазин одежды и обуви',
  electronics: 'магазин электроники',
  home: 'магазин товаров для дома',
};

export function shopKind(shopType?: string) {
  return (shopType && SHOP_KIND[shopType]) || 'магазин';
}

function clip(text: string, max = 160) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (
    (space > max * 0.6 ? cut.slice(0, space) : cut).replace(
      /[\s,.;:—-]+$/u,
      '',
    ) + '…'
  );
}

function includesWord(haystack: string, needle: string) {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

function goodsWord(count: number) {
  const n = Math.abs(count) % 100;
  const last = n % 10;
  if (n > 10 && n < 20) return 'товаров';
  if (last === 1) return 'товар';
  if (last >= 2 && last <= 4) return 'товара';
  return 'товаров';
}

export function storeTitle(store: Store) {
  return `${store.name} — ${shopKind(store.shopType)} ${inCity(store.city)}: цены и наличие`
    .replace(/\s+/g, ' ')
    .replace(' :', ':');
}

export function storeDescription(store: Store) {
  const where = inCity(store.city);
  const parts = [
    `${store.name} — ${shopKind(store.shopType)} ${where}${store.address ? `, ${store.address}` : ''}.`,
  ];
  if (store.categories?.length) {
    parts.push(`${store.categories.slice(0, 4).join(', ')}.`);
  }
  if (store.productCount) {
    parts.push(
      `${store.productCount} ${goodsWord(store.productCount)} с ценами и наличием.`,
    );
  }
  if (store.description?.trim()) parts.push(store.description.trim());
  return clip(parts.join(' '));
}

export function productTitle(p: Product) {
  const where = inCity(p.store.city);
  const price =
    p.salePriceMinor > 0 ? ` за ${formatSom(p.salePriceMinor)}` : '';
  return `${p.name} — купить ${where}${price} | ${p.store.name}`.replace(
    /\s+/g,
    ' ',
  );
}

export function productDescription(p: Product) {
  const where = inCity(p.store.city);
  const stock =
    p.available > 0 ? 'В наличии.' : 'Наличие уточняйте в магазине.';
  const category =
    p.category && !includesWord(p.name, p.category) ? ` (${p.category})` : '';
  const lead = `Купить ${p.name}${category} ${where} за ${formatSom(p.salePriceMinor)} в магазине «${p.store.name}». ${stock}`;
  const own = p.description?.trim();
  return clip(own ? `${lead} ${own}` : lead);
}
