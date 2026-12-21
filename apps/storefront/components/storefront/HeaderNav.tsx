'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { CartLink } from '../CartProvider';
import Icon from './Icon';
import LanguageSwitch from './LanguageSwitch';
import { PICKUP_TODAY_HREF } from '../../lib/storefront-links';

type NavKey = 'home' | 'shops' | 'catalog' | 'pickup' | 'new' | 'category';

function getActiveKey(
  pathname: string,
  params: { sort: string; inStock: string; category: string },
): NavKey | null {
  const isHome = pathname === '/';
  if (isHome && params.category) return 'category';
  if (isHome && params.sort === 'newest') return 'new';
  if (isHome && params.inStock === 'true') return 'pickup';
  if (
    pathname === '/shops' ||
    pathname.startsWith('/shops/') ||
    (pathname.startsWith('/shop/') && !pathname.includes('/products/'))
  ) {
    return 'shops';
  }
  if (
    pathname === '/catalog' ||
    pathname.startsWith('/catalog/') ||
    pathname.includes('/products/')
  ) {
    return 'catalog';
  }
  if (isHome) return 'home';
  return null;
}

type SectionItem = {
  key: string;
  href: string;
  label: string;
  active: boolean;
  pickup?: boolean;
};

function SectionNavLinks({ items }: { items: SectionItem[] }) {
  return (
    <nav className="sf-section-nav" aria-label="Разделы витрины">
      <ul className="sf-container sf-section-nav__list">
        <li>
          <LanguageSwitch />
        </li>
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className={[
                'sf-section-nav__item',
                item.pickup ? 'sf-section-nav__item--pickup' : '',
                item.active ? 'sf-section-nav__item--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-current={item.active ? 'page' : undefined}
              rel={item.href.includes('?') ? 'nofollow' : undefined}
            >
              {item.pickup && (
                <span className="sf-section-nav__dot" aria-hidden="true" />
              )}
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function buildItems(
  categories: string[],
  activeKey: NavKey | null,
  activeCategory: string,
): SectionItem[] {
  return [
    {
      key: 'pickup',
      href: PICKUP_TODAY_HREF,
      label: 'Забрать сегодня',
      active: activeKey === 'pickup',
      pickup: true,
    },
    {
      key: 'shops',
      href: '/shops',
      label: 'Магазины',
      active: activeKey === 'shops',
    },
    {
      key: 'new',
      href: '/?sort=newest#catalog',
      label: 'Новинки',
      active: activeKey === 'new',
    },
    ...categories.slice(0, 6).map((category) => ({
      key: 'category:' + category,
      href: `/?category=${encodeURIComponent(category)}#catalog`,
      label: category,
      active: activeKey === 'category' && activeCategory === category,
    })),
  ];
}

function SectionNavDynamic({ categories }: { categories: string[] }) {
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const params = {
    sort: searchParams.get('sort') || '',
    inStock: searchParams.get('inStock') || '',
    category: searchParams.get('category') || '',
  };
  return (
    <SectionNavLinks
      items={buildItems(
        categories,
        getActiveKey(pathname, params),
        params.category,
      )}
    />
  );
}

/**
 * Second header row: pickup today, shops, new arrivals and the first
 * categories from the API, with aria-current on the active section.
 */
export function SectionNav({ categories }: { categories: string[] }) {
  return (
    <Suspense
      fallback={<SectionNavLinks items={buildItems(categories, null, '')} />}
    >
      <SectionNavDynamic categories={categories} />
    </Suspense>
  );
}

/**
 * Bottom mobile navigation highlighting the active storefront route.
 */
export function MobileNav() {
  const pathname = usePathname() || '/';
  const activeSection = getActiveKey(pathname, {
    sort: '',
    inStock: '',
    category: '',
  });

  return (
    <nav className="sf-home-mobile-nav" aria-label="Мобильная навигация">
      <Link
        href="/"
        aria-current={activeSection === 'home' ? 'page' : undefined}
      >
        <Icon name="home" />
        <span>Главная</span>
      </Link>
      <Link
        href="/catalog"
        aria-current={activeSection === 'catalog' ? 'page' : undefined}
      >
        <Icon name="grid" />
        <span>Каталог</span>
      </Link>
      <Link
        href="/orders"
        aria-current={pathname.startsWith('/orders') ? 'page' : undefined}
      >
        <Icon name="bag" />
        <span>Заказы</span>
      </Link>
      <CartLink variant="mobile" />
      <a href="/buyer">
        <Icon name="user" />
        <span>Профиль</span>
      </a>
    </nav>
  );
}
