import { formatQuantity } from '../api/units';
import { useEffect, useState } from 'react';
import { Link, Outlet, useParams } from 'react-router-dom';
import { api, errorText } from '../api/client';
import { formatDate, formatSom } from '../api/money';
import {
  hasShopPermission,
  type FinancialSummary,
  type Page,
  type SaleSummary,
  type Variant,
} from '../api/types';
import { useSession } from '../auth/SessionProvider';
import { useCurrentShift } from '../pos/use-current-shift';
import WorkspaceShell from './WorkspaceShell';
import OfflineSales from '../offline/OfflineSales';
import {
  comparisonTrend,
  dashboardPeriodRange,
  shopDate,
} from './dashboard-period';

type PeriodKey = 'today' | 'week' | 'month' | 'custom';

function formatDayShort(day: string) {
  try {
    return new Intl.DateTimeFormat('ru-KG', {
      day: 'numeric',
      month: 'short',
    }).format(new Date(day + 'T00:00:00'));
  } catch {
    return day.slice(5);
  }
}

function greeting(now = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Bishkek',
    }).format(now),
  );
  if (hour < 5) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

function todayLabel(now = new Date()) {
  const text = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Bishkek',
  }).format(now);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function shortSom(minor: number) {
  return formatSom(minor).replace(' сом', '');
}

type Bar = { label: string; current: number; previous: number };

/** Hourly bars for «Сегодня», daily bars otherwise; previous period in grey. */
function chartBars(
  period: PeriodKey,
  summary: FinancialSummary | null,
  previous: FinancialSummary | null,
): Bar[] {
  if (!summary) return [];
  if (period === 'today') {
    const now = (summary.hourlySeries ?? []).filter((h) => h.netMinor);
    const before = (previous?.hourlySeries ?? []).filter((h) => h.netMinor);
    const hours = [...now, ...before].map((h) => h.hour);
    const from = Math.min(8, ...hours);
    const to = Math.max(21, ...hours);
    return Array.from({ length: to - from + 1 }, (_, i) => {
      const hour = from + i;
      return {
        label: String(hour),
        current:
          summary.hourlySeries?.find((h) => h.hour === hour)?.netMinor ?? 0,
        previous:
          previous?.hourlySeries?.find((h) => h.hour === hour)?.netMinor ?? 0,
      };
    });
  }
  const days = summary.dailySeries ?? [];
  const before = previous?.dailySeries ?? [];
  return days.map((d, i) => ({
    label: formatDayShort(d.day),
    current: d.netMinor,
    previous: before[i]?.netMinor ?? 0,
  }));
}

export function ShopHome() {
  const { shopId = '' } = useParams();
  const session = useSession();
  const shop = session.user?.shops.find((s) => s.id === shopId);
  const canReports = hasShopPermission(shop, 'reports');
  const canCatalog = shop?.role === 'owner' || shop?.role === 'manager';
  const shift = useCurrentShift(shopId, '', shop?.role !== 'cashier');

  const [period, setPeriod] = useState<PeriodKey>('today');
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [previousSummary, setPreviousSummary] =
    useState<FinancialSummary | null>(null);
  const [lowStock, setLowStock] = useState<Variant[]>([]);
  const [pending, setPending] = useState(0);
  const [sales, setSales] = useState<SaleSummary[]>([]);
  const [salesTotal, setSalesTotal] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!shop) return;
    let alive = true;
    setError('');
    setSummary(null);
    setPreviousSummary(null);
    const tasks: Promise<unknown>[] = [
      api<Page<Variant>>(
        `/shops/${shop.id}/variants?page=1&pageSize=6&stock=attention&sort=stock-asc`,
      ).then((page) => {
        if (alive)
          setLowStock(
            page.items
              .filter((item) => !item.archived)
              .sort((a, b) => (a.available ?? 0) - (b.available ?? 0)),
          );
      }),
      api<Page<Variant>>(`/shops/${shop.id}/variants?page=1&pageSize=100`).then(
        (page) => {
          if (alive)
            setPending(
              page.items.filter(
                (v) => !v.archived && v.publicationStatus === 'pending',
              ).length,
            );
        },
      ),
      api<Page<SaleSummary>>(
        `/shops/${shop.id}/pos/sales?page=1&sort=newest`,
      ).then((page) => {
        if (!alive) return;
        setSales(page.items.slice(0, 5));
        setSalesTotal(page.total);
      }),
    ];
    if (canReports) {
      try {
        const range = dashboardPeriodRange(period, '', '');
        const q = new URLSearchParams({ from: range.from, to: range.to });
        const previous = new URLSearchParams({
          from: range.previousFrom,
          to: range.previousTo,
        });
        tasks.push(
          api<FinancialSummary>(
            `/shops/${shop.id}/reports/summary?${q.toString()}`,
          ).then((data) => alive && setSummary(data)),
          api<FinancialSummary>(
            `/shops/${shop.id}/reports/summary?${previous.toString()}`,
          ).then((data) => alive && setPreviousSummary(data)),
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Неверный диапазон дат');
      }
    }
    void Promise.allSettled(tasks).then((results) => {
      if (!alive) return;
      const failure = results.find((r) => r.status === 'rejected');
      if (failure?.status === 'rejected') setError(errorText(failure.reason));
    });
    return () => {
      alive = false;
    };
  }, [shop, canReports, period]);

  if (!shop) return null;
  const base = `/seller/${shop.id}`;
  const today = shopDate();
  const periodName =
    period === 'today'
      ? 'сегодня'
      : period === 'week'
        ? 'за 7 дней'
        : 'за месяц';
  const receipts = canReports
    ? (summary?.posSalesCount ?? 0) + (summary?.onlineSalesCount ?? 0)
    : salesTotal;
  const revenue = summary?.revenueMinor ?? 0;
  const average = receipts > 0 ? Math.round(revenue / receipts) : 0;
  const margin =
    revenue > 0 ? ((summary?.grossProfitMinor ?? 0) / revenue) * 100 : null;
  const open =
    shift.current &&
    'status' in shift.current &&
    shift.current.status === 'open'
      ? shift.current
      : null;
  const bars = chartBars(period, summary, previousSummary);
  const barMax = Math.max(1, ...bars.flatMap((b) => [b.current, b.previous]));
  const fromDate =
    period === 'today'
      ? today
      : shopDate(new Date(), period === 'week' ? 6 : 29);

  const todo = [
    canReports &&
      (summary?.openOrders ?? 0) > 0 && {
        n: summary!.openOrders,
        title: 'Новые заказы с витрины',
        sub: 'Ждут подтверждения и выдачи',
        tone: 'blue',
        href: `${base}/orders`,
      },
    (lowStock.length > 0 || (summary?.lowStockCount ?? 0) > 0) && {
      n: summary?.lowStockCount ?? lowStock.length,
      title: 'Товары заканчиваются',
      sub: lowStock
        .slice(0, 2)
        .map((v) => `${v.name} · ${formatQuantity(v.available ?? 0, v.unit)}`)
        .join(', '),
      tone: 'amber',
      href: `${base}/products?stock=attention&sort=stock-asc`,
    },
    canReports &&
      (summary?.outstandingCreditMinor ?? 0) > 0 && {
        n: '!',
        title: 'Долги покупателей',
        sub: `Всего ${formatSom(summary!.outstandingCreditMinor ?? 0)}`,
        tone: 'red',
        href: `${base}/debts`,
      },
    canCatalog &&
      pending > 0 && {
        n: pending,
        title: 'Товары на проверке витрины',
        sub: 'Модерация обычно занимает до дня',
        tone: 'grey',
        href: `${base}/products`,
      },
  ].filter(Boolean) as {
    n: number | string;
    title: string;
    sub: string;
    tone: string;
    href: string;
  }[];

  return (
    <div className="shop-home home-mock">
      <header className="home-head">
        <div>
          <p className="home-date">{todayLabel()}</p>
          <h1>{greeting()}</h1>
        </div>
        <div className="home-actions">
          <Link className="button primary" to={`${base}/pos`}>
            Открыть кассу
          </Link>
          {canCatalog && (
            <Link className="button" to={`${base}/receiving`}>
              Новая приёмка
            </Link>
          )}
          {canCatalog && (
            <Link className="button" to={`${base}/products/new`}>
              Создать товар
            </Link>
          )}
        </div>
      </header>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="home-kpis">
        {canReports && (
          <div className="home-kpi">
            <span>Выручка {periodName}</span>
            <strong>{formatSom(revenue)}</strong>
            <small>
              {comparisonTrend(
                summary?.revenueMinor,
                previousSummary?.revenueMinor,
                period === 'custom' ? 'week' : period,
              )}
            </small>
          </div>
        )}
        <div className="home-kpi">
          <span>Чеков</span>
          <strong>{receipts}</strong>
          <small>
            {canReports ? `средний ${formatSom(average)}` : 'в истории продаж'}
          </small>
        </div>
        {canReports && (
          <div className="home-kpi">
            <span>Валовая прибыль</span>
            <strong>{formatSom(summary?.grossProfitMinor ?? 0)}</strong>
            <small>
              {margin === null
                ? 'маржа появится после продаж'
                : `маржа ${margin.toFixed(1).replace('.', ',')}%`}
            </small>
          </div>
        )}
        <div className="home-kpi">
          <span>В кассе сейчас</span>
          <strong>{open ? formatSom(open.expectedCashMinor) : '—'}</strong>
          <small>{open ? 'смена открыта' : 'смена закрыта'}</small>
        </div>
      </div>

      <div className="home-row">
        {canReports && (
          <section className="home-card home-chart">
            <div className="home-card-head">
              <h2>
                {period === 'today' ? 'Продажи по часам' : 'Продажи по дням'}
              </h2>
              <div
                className="home-periods"
                role="group"
                aria-label="Период обзора"
              >
                {(
                  [
                    ['today', 'Сегодня'],
                    ['week', '7 дней'],
                    ['month', 'Месяц'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={period === key ? 'active' : undefined}
                    aria-pressed={period === key}
                    onClick={() => setPeriod(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="home-legend">
              <span>
                <i className="now" />
                {period === 'today' ? 'Сегодня' : 'Этот период'}
              </span>
              <span>
                <i className="before" />
                {period === 'today' ? 'Вчера' : 'Прошлый период'}
              </span>
            </div>
            <div
              className="home-bars"
              role="img"
              aria-label="Выручка за период и за прошлый период"
            >
              {bars.map((bar) => (
                <span
                  key={bar.label}
                  className="home-bar"
                  title={`${bar.label}: ${formatSom(bar.current)}`}
                >
                  <span
                    className="before"
                    style={{ height: `${(bar.previous / barMax) * 100}%` }}
                  />
                  <span
                    className="now"
                    style={{ height: `${(bar.current / barMax) * 100}%` }}
                  />
                </span>
              ))}
            </div>
            <div className="home-bar-labels">
              {bars.map((bar, i) => (
                <span key={bar.label}>
                  {bars.length > 16 && i % 3 ? '' : bar.label}
                </span>
              ))}
            </div>
          </section>
        )}
        <section className="home-card home-todo">
          <h2>Требует внимания</h2>
          {todo.length === 0 && (
            <p className="muted">Всё в порядке — срочных дел нет.</p>
          )}
          {todo.map((item) => (
            <Link key={item.title} to={item.href} className="home-todo-item">
              <span className={`home-todo-n ${item.tone}`}>{item.n}</span>
              <span className="home-todo-text">
                <b>{item.title}</b>
                <small>{item.sub}</small>
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          ))}
          <Link
            className="home-todo-all"
            to={`${base}/products?stock=attention&sort=stock-asc`}
          >
            Смотреть все остатки
          </Link>
        </section>
      </div>

      <div className="home-row">
        {canReports && (
          <section className="home-card home-list">
            <div className="home-card-head">
              <h2>Лидеры {periodName}</h2>
              <Link to={`${base}/products?sort=popular`}>Смотреть все</Link>
            </div>
            {(summary?.topProducts ?? []).length === 0 && (
              <p className="muted">Продаж за период пока нет.</p>
            )}
            {(summary?.topProducts ?? []).slice(0, 5).map((item) => (
              <div className="home-list-row" key={item.id}>
                <span>{item.name}</span>
                <span>
                  <small>{formatQuantity(item.quantitySold, item.unit)}</small>
                  <b>{shortSom(item.revenueMinor)}</b>
                </span>
              </div>
            ))}
          </section>
        )}
        <section className="home-card home-list">
          <div className="home-card-head">
            <h2>Последние продажи</h2>
            <Link to={`${base}/sales?from=${fromDate}&to=${today}`}>
              Смотреть все
            </Link>
          </div>
          {sales.length === 0 && <p className="muted">Продаж пока нет.</p>}
          {sales.map((sale) => (
            <Link
              className="home-list-row"
              key={sale.id}
              to={`${base}/sales/${sale.id}`}
            >
              <span>
                <b>Чек #{sale.id.slice(0, 6).toUpperCase()}</b>
                <small> · {formatDate(sale.createdAt)}</small>
              </span>
              <b>{formatSom(sale.totalMinor)}</b>
            </Link>
          ))}
        </section>
        <section className="home-card home-list">
          <h2>Касса</h2>
          <div className="home-list-row">
            <span className="home-till">
              <i className={open ? 'on' : ''} />
              <span>
                <b>{shop.name}</b>
                {open
                  ? ` · смена с ${formatDate(open.openedAt)}`
                  : ' · смена закрыта'}
              </span>
            </span>
            <b>
              {open ? shortSom(open.salesCashMinor + open.salesCardMinor) : '—'}
            </b>
          </div>
          {lowStock.slice(0, 3).map((v) => (
            <div className="home-list-row" key={v.id}>
              <span>{v.name}</span>
              <span className="home-stock">
                осталось {formatQuantity(v.available ?? 0, v.unit)}
              </span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

export default function SellerLayout() {
  const { shopId } = useParams();
  const { user } = useSession();
  return (
    <WorkspaceShell>
      {user && shopId && (
        <OfflineSales
          key={shopId + user.userId}
          userId={user.userId}
          shopId={shopId}
        />
      )}
      <Outlet />
    </WorkspaceShell>
  );
}
