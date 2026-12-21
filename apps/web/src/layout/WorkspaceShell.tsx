import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../auth/SessionProvider';
import { errorText } from '../api/client';
import { AdminBrand, AdminIdentity } from '../platform/AdminKit';
import { InstallApp } from '../pwa/InstallApp';
import { useCurrentShift } from '../pos/use-current-shift';
import {
  desktopShopMenu,
  settingsTabs,
  shopStart,
  workspaceContext,
  workspaceMenu,
  workspaceStart,
} from './workspace-navigation';
import type { Shop } from '../api/types';

function useWideScreen() {
  const query = '(min-width: 821px)';
  const [wide, setWide] = useState(
    () =>
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function' ||
      window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

function NavIcon({ label }: { label: string }) {
  switch (label) {
    case 'Главная':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m3 10.5 9-7.5 9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
        </svg>
      );
    case 'Касса':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="20" r="1.5" />
          <circle cx="17" cy="20" r="1.5" />
          <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.8a1.5 1.5 0 0 0 1.5-1.1L21 7H6" />
        </svg>
      );
    case 'Приёмка':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="m7 10 5 5 5-5M12 15V3" />
        </svg>
      );
    case 'Клиенты':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 21v-2a6.5 6.5 0 0 1 13 0v2M17 7a3.5 3.5 0 0 1 0 7M18 17a5 5 0 0 1 3.5 4" />
        </svg>
      );
    case 'Товары':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
        </svg>
      );
    case 'Отчёты':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 19h16M8 15V9M12 15V5M16 15v-3" />
        </svg>
      );
    case 'Ещё':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="5" cy="12" r="1.4" fill="currentColor" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
          <circle cx="19" cy="12" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'Обзор':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </svg>
      );
    case 'Модерация товаров':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case 'Партнёры':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'Баннеры витрины':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
          <circle cx="9" cy="9" r="2" />
          <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
        </svg>
      );
    case 'Финансовый доступ':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect width="20" height="14" x="2" y="5" rx="2" />
          <line x1="2" x2="22" y1="10" y2="10" />
        </svg>
      );
    case 'Аудит':
    case 'Журнал решений':
      return (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" x2="8" y1="13" y2="13" />
          <line x1="16" x2="8" y1="17" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      );
    default: {
      const path = extraNavIcons[label];
      return path ? (
        <svg
          className="workspace-nav-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={path} />
        </svg>
      ) : null;
    }
  }
}

// Icons for sections that the grouped desktop menu shows at all times.
const extraNavIcons: Record<string, string> = {
  Продажа: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  Долги:
    'M5 6h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM3 10h18M16 14h2',
  Этикетки: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
  Клиенты:
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21a6 6 0 0 1 12 0M16 3.5a4 4 0 0 1 0 7M21 21a6 6 0 0 0-3-5.2',
  Настройки:
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
  Смена: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  'Продажи и возвраты': 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  Продажи: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  Инвентаризация:
    'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6M9 16h3',
  Категории: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  'Печать этикеток': 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
  Заказы: 'M5 7h14l-1 13H6zM9 7a3 3 0 0 1 6 0',
  'Клиенты и долги':
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21a6 6 0 0 1 12 0M16 3.5a4 4 0 0 1 0 7M21 21a6 6 0 0 0-3-5.2',
  'Станция печати':
    'M7 9V3h10v6M5 9h14a2 2 0 0 1 2 2v5h-4M7 16H3v-5a2 2 0 0 1 2-2M7 14h10v7H7z',
  'Терминал и ККМ': 'M4 3h16v18l-3-2-3 2-2-2-2 2-3-2-3 2zM8 8h8M8 12h8',
  Витрина:
    'M3 9l1.5-5h15L21 9M3 9h18v11H3zM3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0',
  Сотрудники:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9',
  'Telegram-бот': 'M21 4 3 11l6 2 2 6 3-4 5 4z',
};

// The raised button in the middle of the phone bar: opens the till with the
// camera already scanning, so a cashier can sell straight away.
function ScanNavButton({ href }: { href: string }) {
  return (
    <Link
      to={href}
      state={{ scanRequest: Date.now() }}
      className="workspace-scan"
      title="Сканировать товар и продать"
    >
      <span className="workspace-scan-orb" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16" />
          <path d="M8 8.5v7M11 8.5v7M13.5 8.5v7M16 8.5v7" strokeWidth="1.6" />
        </svg>
        <span className="workspace-scan-beam" />
      </span>
      <span className="workspace-scan-label">Скан</span>
    </Link>
  );
}

function shiftTime(iso: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Bishkek',
  }).format(new Date(iso));
}

// Bottom card of the mockup sidebar: is the till open right now.
function ShiftStatusCard({ shop }: { shop: Shop }) {
  const { current, loading } = useCurrentShift(shop.id);
  if (loading) return null;
  const open = !!current && 'status' in current && current.status === 'open';
  const busy = !!current && 'occupied' in current;
  return (
    <Link
      to={`/seller/${shop.id}/shift`}
      className={`workspace-shift-card${open ? ' is-open' : ''}`}
    >
      <span className="workspace-shift-dot" aria-hidden="true" />
      <span className="workspace-shift-text">
        <b>
          {open ? 'Смена открыта' : busy ? 'Кассы заняты' : 'Смена закрыта'}
        </b>
        {open && current && 'openedAt' in current
          ? `${current.registerName ? current.registerName + ' · ' : ''}с ${shiftTime(current.openedAt)}`
          : busy
            ? 'Смены ведут другие сотрудники'
            : 'Откройте смену, чтобы продавать'}
      </span>
    </Link>
  );
}

export default function WorkspaceShell({
  children,
  headerTools,
}: {
  children: ReactNode;
  headerTools?: ReactNode;
}) {
  const session = useSession(),
    location = useLocation(),
    navigate = useNavigate();
  const [error, setError] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const wide = useWideScreen();
  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [moreOpen]);
  if (session.loading)
    return (
      <p role="status" className="loading">
        Загрузка…
      </p>
    );
  if (!session.user)
    return (
      <Navigate
        to="/seller/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  const user = session.user,
    context = workspaceContext(user, location.pathname, location.search);
  const choices = [
    ...(user.platformAdmin
      ? [{ value: 'platform', label: 'Платформа', href: '/platform/admin' }]
      : []),
    ...user.shops.map((shop) => ({
      value: `shop:${shop.id}`,
      label: `Магазин: ${shop.name}`,
      href: shopStart(shop),
    })),
    ...(user.shops.length > 1
      ? [{ value: 'shops', label: 'Мои магазины', href: '/seller?view=shops' }]
      : []),
  ];
  const value =
    context.kind === 'shop' ? `shop:${context.shop.id}` : context.kind;
  const title =
    context.kind === 'shop'
      ? context.shop.name
      : context.kind === 'platform'
        ? 'Платформа'
        : context.kind === 'shops'
          ? 'Мои магазины'
          : 'Рабочий кабинет';
  const role =
    context.kind === 'platform'
      ? 'Администратор платформы'
      : context.kind === 'shop'
        ? { owner: 'Владелец', manager: 'Менеджер', cashier: 'Кассир' }[
            context.shop.role
          ]
        : context.kind === 'forbidden'
          ? 'Нет доступа'
          : context.kind === 'empty'
            ? 'Доступ пока не выдан'
            : 'Выбор магазина';
  const menu = workspaceMenu(context, location.pathname, location.search);
  const mockupShell = wide && context.kind === 'shop';
  const groups =
    mockupShell && context.kind === 'shop'
      ? desktopShopMenu(context.shop, location.pathname)
      : menu;
  const tabs =
    context.kind === 'shop'
      ? settingsTabs(context.shop, location.pathname)
      : [];
  const hasMoreGroup = groups.some((group) => group.label === 'Ещё');
  // Phones in a shop: the rarer sections open as a side menu from the burger
  // next to the shop picker, so the bottom bar keeps «Скан» in the middle.
  const drawer = !wide && context.kind === 'shop';
  const avatarText = user.email.trim().slice(0, 2).toUpperCase() || 'MS';
  return (
    <div
      className={`app-shell admin-kit-shell workspace-shell workspace-${context.kind}${mockupShell ? ' mockup-shell' : ''}`}
    >
      <aside className="sidebar admin-kit-sidebar">
        {mockupShell && context.kind === 'shop' ? (
          <Link
            to={`/seller/${context.shop.id}`}
            className="workspace-shop-brand"
          >
            <span className="workspace-shop-logo" aria-hidden="true">
              {context.shop.name.trim().charAt(0).toUpperCase() || 'M'}
            </span>
            <span className="workspace-shop-name">
              <b>{context.shop.name}</b>
              <small>{role}</small>
            </span>
          </Link>
        ) : (
          <AdminBrand to={workspaceStart(user)} subtitle="Рабочий кабинет" />
        )}
        <div
          className={
            mockupShell && choices.length <= 1
              ? 'workspace-context visually-hidden'
              : 'workspace-context'
          }
        >
          {drawer && (
            <button
              type="button"
              className="workspace-burger"
              aria-label="Меню разделов"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((open) => !open)}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          )}
          <label htmlFor="workspace-context-select">Рабочий контекст</label>
          <select
            id="workspace-context-select"
            value={value}
            disabled={!choices.length}
            onChange={(e) => {
              const choice = choices.find((c) => c.value === e.target.value);
              if (choice) navigate(choice.href);
            }}
          >
            {!choices.some((c) => c.value === value) && (
              <option value={value} disabled>
                {context.kind === 'empty'
                  ? 'Нет доступных магазинов'
                  : 'Выберите контекст'}
              </option>
            )}
            {choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
          {!mockupShell && <small>{role}</small>}
        </div>
        <nav aria-label="Разделы кабинета">
          {groups.map((group) => (
            <div className="workspace-nav-group" key={group.label}>
              {group.label === 'Ещё' ? (
                <details
                  className={`workspace-more${drawer ? ' workspace-drawer' : ''}${group.items.some((item) => item.active) ? ' has-active' : ''}`}
                  open={
                    moreOpen ||
                    (!drawer &&
                      typeof window !== 'undefined' &&
                      window.innerWidth > 820 &&
                      group.items.some((item) => item.active))
                  }
                  onToggle={(e) => setMoreOpen(e.currentTarget.open)}
                >
                  <summary>
                    <NavIcon label="Ещё" />
                    <span>Ещё</span>
                  </summary>
                  {drawer && (
                    <button
                      type="button"
                      className="workspace-drawer-backdrop"
                      aria-label="Закрыть меню"
                      tabIndex={-1}
                      onClick={() => setMoreOpen(false)}
                    />
                  )}
                  <div className="workspace-more-sheet">
                    {drawer && moreOpen && context.kind === 'shop' && (
                      <div className="workspace-drawer-head">
                        <span
                          className="workspace-drawer-logo"
                          aria-hidden="true"
                        >
                          {context.shop.name.trim().charAt(0).toUpperCase() ||
                            'M'}
                        </span>
                        <span className="workspace-drawer-title">
                          <b>{context.shop.name}</b>
                          <small>{role}</small>
                        </span>
                        <button
                          type="button"
                          className="workspace-drawer-close"
                          aria-label="Закрыть меню"
                          onClick={() => setMoreOpen(false)}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            aria-hidden="true"
                          >
                            <path d="M6 6l12 12M18 6 6 18" />
                          </svg>
                        </button>
                      </div>
                    )}
                    {group.items.map((item) => (
                      <Link
                        key={item.href}
                        to={item.href}
                        className={item.active ? 'active' : undefined}
                        aria-current={item.active ? 'page' : undefined}
                      >
                        {drawer && <NavIcon label={item.label} />}
                        <span>{item.label}</span>
                      </Link>
                    ))}
                    <InstallApp className="workspace-install workspace-install-more" />
                  </div>
                </details>
              ) : (
                <>
                  {group.label && (
                    <p className="workspace-nav-label">{group.label}</p>
                  )}
                  {group.items.map((item) =>
                    item.kind === 'scan' ? (
                      <ScanNavButton key="scan" href={item.href} />
                    ) : (
                      <Link
                        key={item.href}
                        to={item.href}
                        className={item.active ? 'active' : undefined}
                        aria-current={item.active ? 'page' : undefined}
                      >
                        <NavIcon label={item.label} />
                        <span>{item.label}</span>
                      </Link>
                    ),
                  )}
                </>
              )}
            </div>
          ))}
        </nav>
        {!hasMoreGroup && <InstallApp className="workspace-install" />}
        {mockupShell && context.kind === 'shop' && (
          <ShiftStatusCard shop={context.shop} />
        )}
        <div className="sidebar-bottom admin-kit-sidebar-bottom">
          <span className="workspace-mobile-avatar" aria-hidden="true">
            {avatarText}
          </span>
          <button
            onClick={() =>
              void session.logout().catch((e) => setError(errorText(e)))
            }
          >
            Выйти
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      </aside>
      <div className="workspace admin-kit-main">
        <header className="topbar admin-kit-topbar">
          <div className="workspace-header-main">
            <span>{title}</span>
            {headerTools}
          </div>
          <AdminIdentity email={user.email} role="Аккаунт" />
        </header>
        <main className="content admin-kit-content">
          {context.kind === 'forbidden' ? (
            <p role="alert" className="error">
              Нет доступа к этому разделу. Выберите доступный контекст.
            </p>
          ) : (
            <>
              {tabs.length > 0 && (
                <div className="workspace-settings">
                  <h1 className="workspace-settings-title">Настройки</h1>
                  <nav
                    className="workspace-settings-tabs"
                    aria-label="Разделы настроек"
                  >
                    {tabs.map((tab) => (
                      <Link
                        key={tab.href}
                        to={tab.href}
                        className={tab.active ? 'active' : undefined}
                        aria-current={tab.active ? 'page' : undefined}
                      >
                        {tab.label}
                      </Link>
                    ))}
                  </nav>
                </div>
              )}
              {children}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
