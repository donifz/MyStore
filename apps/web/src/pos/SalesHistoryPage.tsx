import { formatQuantity, isMeasured, quantityText } from '../api/units';
import Pagination from '../components/Pagination';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../api/client';
import {
  hasShopPermission,
  type Page,
  type SaleDetail,
  type SaleSummary,
} from '../api/types';
import { formatSom, formatDate } from '../api/money';
import { useSession } from '../auth/SessionProvider';
import { shopDate } from '../layout/dashboard-period';

function shortCheckCode(id: string) {
  return id.slice(0, 8).toUpperCase();
}

type SaleStatusFilter = 'all' | 'returned' | 'credit';

export default function SalesHistoryPage() {
  const { shopId } = useParams(),
    s = useSession(),
    [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(() => {
    const p = Number(searchParams.get('page'));
    return Number.isFinite(p) && p >= 1 ? p : 1;
  });
  const [q, setQ] = useState(() => searchParams.get('q') ?? '');
  const [sort, setSort] = useState(() => searchParams.get('sort') || 'newest');
  const [method, setMethod] = useState(() => searchParams.get('method') ?? '');
  const [status, setStatus] = useState<SaleStatusFilter>(() => {
    const raw = searchParams.get('status');
    return raw === 'returned' || raw === 'credit' ? raw : 'all';
  });
  const [fromDate, setFromDate] = useState(
    () => searchParams.get('from') ?? '',
  );
  const [toDate, setToDate] = useState(() => searchParams.get('to') ?? '');
  const [data, setData] = useState<Page<SaleSummary> | null>(null);
  const [error, setError] = useState('');
  const shop = s.user?.shops.find((x) => x.id === shopId);
  const owner =
    hasShopPermission(shop, 'return') || hasShopPermission(shop, 'reports');

  const searchParamsString = searchParams.toString();
  const searchParamsRef = useRef(searchParamsString);
  searchParamsRef.current = searchParamsString;
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  useEffect(() => {
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    if (method) next.set('method', method);
    if (status !== 'all') next.set('status', status);
    if (fromDate) next.set('from', fromDate);
    if (toDate) next.set('to', toDate);
    if (sort !== 'newest') next.set('sort', sort);
    if (page > 1) next.set('page', String(page));
    const nextStr = next.toString();
    if (nextStr !== searchParamsRef.current) {
      setSearchParamsRef.current(next, { replace: true });
    }
  }, [q, method, status, fromDate, toDate, sort, page]);

  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams({
      page: String(page),
      sort,
    });
    if (method) params.set('method', method);
    if (q.trim()) params.set('q', q.trim());
    if (status !== 'all') params.set('status', status);
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    api<Page<SaleSummary>>(`/shops/${shopId}/pos/sales?${params.toString()}`)
      .then((r) => {
        if (alive) {
          setData(r);
          setError('');
        }
      })
      .catch((e) => {
        if (alive) setError(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, [shopId, page, sort, method, q, status, fromDate, toDate]);

  const hasActiveFilters =
    Boolean(q.trim()) ||
    Boolean(method) ||
    status !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  function resetFilters() {
    setQ('');
    setMethod('');
    setStatus('all');
    setFromDate('');
    setToDate('');
    setSort('newest');
    setPage(1);
  }

  const today = shopDate(new Date(), 0);
  const period =
    !fromDate && !toDate
      ? 'all'
      : fromDate === today && toDate === today
        ? 'today'
        : fromDate === shopDate(new Date(), 1) &&
            toDate === shopDate(new Date(), 1)
          ? 'yesterday'
          : fromDate === shopDate(new Date(), 6) && toDate === today
            ? 'week'
            : fromDate === shopDate(new Date(), 29) && toDate === today
              ? 'month'
              : 'custom';
  const [customPeriod, setCustomPeriod] = useState(false);
  function choosePeriod(value: string) {
    setCustomPeriod(value === 'custom');
    const range: Record<string, [string, string]> = {
      all: ['', ''],
      today: [today, today],
      yesterday: [shopDate(new Date(), 1), shopDate(new Date(), 1)],
      week: [shopDate(new Date(), 6), today],
      month: [shopDate(new Date(), 29), today],
    };
    if (range[value]) {
      setFromDate(range[value][0]);
      setToDate(range[value][1]);
    }
    setPage(1);
  }

  // Wide screens: a click previews the receipt beside the list (mockup);
  // narrow screens open the sale page.
  const wide =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(min-width: 1101px)').matches;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const items = data?.items ?? [];
  const previewId = wide ? (selectedId ?? items[0]?.id ?? null) : null;
  const [preview, setPreview] = useState<SaleDetail | null>(null);
  useEffect(() => {
    if (!previewId) return setPreview(null);
    let alive = true;
    api<SaleDetail>(`/shops/${shopId}/pos/sales/${previewId}`)
      .then((sale) => alive && setPreview(sale))
      .catch(() => alive && setPreview(null));
    return () => {
      alive = false;
    };
  }, [shopId, previewId]);

  const previewTag = preview
    ? saleTag(items.find((sale) => sale.id === preview.id) ?? preview)
    : null;

  const groups: { day: string; label: string; sales: SaleSummary[] }[] = [];
  for (const sale of items) {
    const day = shopDate(new Date(sale.createdAt), 0);
    let group = groups.find((g) => g.day === day);
    if (!group) {
      group = { day, label: dayLabel(day, today), sales: [] };
      groups.push(group);
    }
    group.sales.push(sale);
  }

  return (
    <div className={`sales-history${wide ? ' with-preview' : ''}`}>
      <div className="sales-history-main">
        <div className="page-heading sales-history-heading">
          <div>
            <h1>История продаж</h1>
            <p className="muted">
              {owner ? 'Продажи магазина' : 'Ваши продажи'}
              {data ? ` · ${data.total} чек.` : ''}
            </p>
          </div>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="sales-filter-row">
          <label className="sales-search">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              aria-label="Поиск чека"
              value={q}
              placeholder="Номер чека, товар или штрихкод"
              onChange={(event) => {
                setQ(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Период"
            value={customPeriod ? 'custom' : period}
            onChange={(event) => choosePeriod(event.target.value)}
          >
            <option value="all">За всё время</option>
            <option value="today">Сегодня</option>
            <option value="yesterday">Вчера</option>
            <option value="week">7 дней</option>
            <option value="month">30 дней</option>
            <option value="custom">Свой период…</option>
          </select>
          <select
            aria-label="Способ оплаты"
            value={method}
            onChange={(event) => {
              setMethod(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Все оплаты</option>
            <option value="cash">Наличные</option>
            <option value="card">Карта</option>
          </select>
          <select
            aria-label="Статус"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as SaleStatusFilter);
              setPage(1);
            }}
          >
            <option value="all">Все чеки</option>
            <option value="returned">С возвратами</option>
            <option value="credit">В долг</option>
          </select>
          <select
            aria-label="Сортировка"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="newest">Сначала новые</option>
            <option value="oldest">Сначала старые</option>
            <option value="total-desc">По сумме: больше</option>
            <option value="total-asc">По сумме: меньше</option>
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setCustomPeriod(false);
                resetFilters();
              }}
            >
              Сбросить
            </button>
          )}
        </div>
        {(customPeriod || period === 'custom') && (
          <div className="sales-custom-period">
            <label>
              Период с
              <input
                type="date"
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label>
              Период по
              <input
                type="date"
                value={toDate}
                onChange={(event) => {
                  setToDate(event.target.value);
                  setPage(1);
                }}
              />
            </label>
          </div>
        )}
        {groups.length > 0 && (
          <section className="sales-history-list">
            {groups.map((group) => (
              <div key={group.day}>
                <div className="sales-day-head">
                  <span>{group.label}</span>
                  <span>
                    {group.sales.length} чек. ·{' '}
                    {formatSom(
                      group.sales.reduce((n, sale) => n + sale.totalMinor, 0),
                    )}
                  </span>
                </div>
                {group.sales.map((sale) => {
                  const tag = saleTag(sale);
                  return (
                    <Link
                      key={sale.id}
                      to={sale.id}
                      aria-label="Открыть продажу"
                      title={`Чек #${shortCheckCode(sale.id)}`}
                      className={`sales-row${previewId === sale.id ? ' selected' : ''}`}
                      onClick={(event) => {
                        if (!wide) return;
                        event.preventDefault();
                        setSelectedId(sale.id);
                      }}
                    >
                      <span className="sales-row-no">
                        <b className="code">Чек #{shortCheckCode(sale.id)}</b>
                        <small>{saleTime(sale.createdAt)}</small>
                      </span>
                      <span className="sales-row-what">
                        {sale.isCredit ? 'Продажа в долг' : 'Продажа'}
                        {sale.hasReturns ? ' · есть возврат' : ''}
                      </span>
                      <span className={`sales-tag ${tag.tone}`}>
                        {tag.label}
                      </span>
                      {sale.hasReturns && (
                        <span className="sales-tag red">Возврат</span>
                      )}
                      <b className="sales-row-sum">
                        {formatSom(sale.totalMinor)}
                      </b>
                    </Link>
                  );
                })}
              </div>
            ))}
          </section>
        )}
        {data && !data.items.length && (
          <p className="empty-state">
            {hasActiveFilters
              ? 'По выбранным фильтрам продаж не найдено.'
              : 'Продаж пока нет.'}
          </p>
        )}
        {data && (
          <Pagination
            page={page}
            total={data.total}
            size={data.pageSize}
            onPage={setPage}
          />
        )}
      </div>
      {wide && preview && previewTag && (
        <aside className="sales-preview" aria-label="Просмотр чека">
          <div className="sales-preview-head">
            <div>
              <h2>Чек #{shortCheckCode(preview.id)}</h2>
              <p>{formatDate(preview.createdAt)}</p>
            </div>
            <span className={`sales-tag ${previewTag.tone}`}>
              {previewTag.label}
            </span>
          </div>
          <div className="sales-receipt">
            <div className="sales-receipt-shop">{shop?.name}</div>
            <hr />
            {preview.lines.map((line) => (
              <div className="sales-receipt-line" key={line.id}>
                <span>
                  {line.name} ×{' '}
                  {isMeasured(line.unit)
                    ? formatQuantity(line.quantity, line.unit)
                    : line.quantity}
                  {line.returnedQuantity > 0 && (
                    <small>
                      {' '}
                      (возвращено{' '}
                      {quantityText(line.returnedQuantity, line.unit)})
                    </small>
                  )}
                </span>
                <span>
                  {formatSom(line.quantity * line.unitPriceMinor).replace(
                    ' сом',
                    '',
                  )}
                </span>
              </div>
            ))}
            <hr />
            <div className="sales-receipt-total">
              <span>Итого</span>
              <span>{formatSom(preview.totalMinor)}</span>
            </div>
            <div className="sales-receipt-note">
              Не является фискальным чеком
            </div>
          </div>
          <div className="sales-preview-actions">
            <Link className="button" to={preview.id}>
              Печать чека
            </Link>
            {hasShopPermission(shop, 'return') && (
              <Link className="button dark" to={`${preview.id}/return`}>
                Оформить возврат
              </Link>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}

function dayLabel(day: string, today: string) {
  const date = new Date(`${day}T12:00:00+06:00`);
  const text = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Bishkek',
  }).format(date);
  return day === today ? `Сегодня, ${text}` : text;
}

function saleTime(iso: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Bishkek',
  }).format(new Date(iso));
}

function saleTag(sale: SaleSummary) {
  if (sale.isCredit) return { label: 'В долг', tone: 'amber' };
  if (sale.method === 'cash') return { label: 'Наличные', tone: 'green' };
  if (sale.method === 'card') return { label: 'Карта', tone: 'blue' };
  return { label: 'Без оплаты', tone: 'neutral' };
}
