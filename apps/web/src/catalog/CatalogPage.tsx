import {
  formatQuantity,
  formatUnitPrice,
  priceOf,
  unitScale,
} from '../api/units';
import Pagination from '../components/Pagination';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, errorText } from '../api/client';
import { useShopLiveSync } from '../api/use-shop-live-sync';
import { Page, Variant } from '../api/types';
import { formatSom } from '../api/money';
import { formatDate } from '../api/money';
import { useSession } from '../auth/SessionProvider';
import BarcodeLabel, {
  isSmallLabelBarcodeDense,
  LabelPrintPage,
  LabelSize,
  normalizeLabelCopies,
} from './BarcodeLabel';
import { encodeCode128B } from './code128';
import ProductThumb from './ProductThumb';
import CameraScanner from '../scanner/CameraScanner';
import { shouldKeepScannerFocus } from '../scanner/scan-focus';

type StockFilter = 'all' | 'in_stock' | 'low' | 'out' | 'attention';
type VisibilityFilter = 'all' | 'published' | 'hidden' | 'no_photo';

function useIsMobileCatalog() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false,
  );
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mql = window.matchMedia('(max-width: 767px)');
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    setIsMobile(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

export default function CatalogPage() {
  const isMobile = useIsMobileCatalog();
  const { shopId } = useParams(),
    session = useSession(),
    [searchParams, setSearchParams] = useSearchParams(),
    [q, setQ] = useState(() => searchParams.get('q') ?? ''),
    [page, setPage] = useState(() => {
      const p = Number(searchParams.get('page'));
      return Number.isFinite(p) && p >= 1 ? p : 1;
    }),
    [archived, setArchived] = useState(
      () => searchParams.get('archived') === 'true',
    ),
    [sort, setSort] = useState(() => {
      const s = searchParams.get('sort');
      if (s) return s;
      const rawStock = searchParams.get('stock');
      if (
        rawStock === 'attention' ||
        rawStock === 'low' ||
        rawStock === 'out'
      ) {
        return 'stock-asc';
      }
      return 'newest';
    }),
    [stockFilter, setStockFilter] = useState<StockFilter>(() => {
      const raw = searchParams.get('stock');
      return raw === 'in_stock' ||
        raw === 'low' ||
        raw === 'out' ||
        raw === 'attention'
        ? raw
        : 'all';
    }),
    [category, setCategory] = useState(
      () => searchParams.get('category') ?? '',
    ),
    [visibility, setVisibility] = useState<VisibilityFilter>(() => {
      const raw = searchParams.get('visibility');
      return raw === 'published' || raw === 'hidden' || raw === 'no_photo'
        ? raw
        : 'all';
    }),
    [categories, setCategories] = useState<{ name: string; count: number }[]>(
      [],
    ),
    [data, setData] = useState<Page<Variant> | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [refreshTick, setRefreshTick] = useState(0),
    [barcodeProduct, setBarcodeProduct] = useState<Variant | null>(null),
    [selectedProducts, setSelectedProducts] = useState<Record<string, Variant>>(
      {},
    ),
    [printCopies, setPrintCopies] = useState<Record<string, string>>({}),
    [bulkPrintOpen, setBulkPrintOpen] = useState(false),
    [bulkLabelSize, setBulkLabelSize] = useState<LabelSize>('30x20'),
    [scannerFocused, setScannerFocused] = useState(() =>
      shouldKeepScannerFocus(),
    ),
    [cameraScannerOpen, setCameraScannerOpen] = useState(false),
    [filtersOpen, setFiltersOpen] = useState(false),
    searchInputRef = useRef<HTMLInputElement>(null);
  const role = session.user?.shops.find((x) => x.id === shopId)?.role;

  const searchParamsString = searchParams.toString();
  const searchParamsRef = useRef(searchParamsString);
  searchParamsRef.current = searchParamsString;
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  useEffect(() => {
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    if (archived) next.set('archived', 'true');
    if (stockFilter !== 'all') next.set('stock', stockFilter);
    if (category) next.set('category', category);
    if (visibility !== 'all') next.set('visibility', visibility);
    if (sort !== 'newest') next.set('sort', sort);
    if (page > 1) next.set('page', String(page));
    const nextStr = next.toString();
    if (nextStr !== searchParamsRef.current) {
      setSearchParamsRef.current(next, { replace: true });
    }
  }, [q, archived, stockFilter, category, visibility, sort, page]);

  useEffect(() => {
    if (!shouldKeepScannerFocus()) return;
    searchInputRef.current?.focus({ preventScroll: true });

    const keepFocus = () => {
      if (barcodeProduct || cameraScannerOpen || bulkPrintOpen) return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.getAttribute('contenteditable') === 'true')
      ) {
        return;
      }
      requestAnimationFrame(() => {
        const currentActive = document.activeElement;
        if (
          currentActive &&
          (currentActive.tagName === 'INPUT' ||
            currentActive.tagName === 'TEXTAREA' ||
            currentActive.tagName === 'SELECT' ||
            currentActive.getAttribute('contenteditable') === 'true')
        ) {
          return;
        }
        searchInputRef.current?.focus({ preventScroll: true });
        setScannerFocused(true);
      });
    };

    const handleGlobalClick = (event: MouseEvent) => {
      if (barcodeProduct || cameraScannerOpen || bulkPrintOpen) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          'input, textarea, select, button, a, [role="button"], [role="dialog"], [role="tab"], .pagination, .barcode-dialog',
        )
      ) {
        return;
      }
      keepFocus();
    };

    const handleWindowFocus = (event: FocusEvent) => {
      if (event.target !== window && event.target !== document) return;
      keepFocus();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        keepFocus();
      }
    };

    window.addEventListener('click', handleGlobalClick);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('click', handleGlobalClick);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [barcodeProduct, cameraScannerOpen, bulkPrintOpen]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    const stockParam = stockFilter !== 'all' ? `&stock=${stockFilter}` : '';
    const categoryParam = category
      ? `&category=${encodeURIComponent(category)}`
      : '';
    const visibilityParam =
      visibility !== 'all' ? `&visibility=${visibility}` : '';
    api<Page<Variant>>(
      `/shops/${shopId}/variants?q=${encodeURIComponent(q)}&page=${page}&archived=${archived}&sort=${sort}&facets=true${stockParam}${categoryParam}${visibilityParam}`,
    )
      .then((r) => {
        if (alive) {
          setData(r);
          const facetList = r.facets ?? (r as any).categories;
          if (facetList?.length) setCategories(facetList);
        }
      })
      .catch((e) => {
        if (alive) setError(errorText(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [
    shopId,
    q,
    page,
    archived,
    stockFilter,
    category,
    visibility,
    sort,
    refreshTick,
  ]);
  useShopLiveSync(
    shopId,
    [
      'inventory.updated',
      'catalog.updated',
      'receiving.updated',
      'sale.updated',
    ],
    () => setRefreshTick((tick) => tick + 1),
  );
  const selectedList = Object.values(selectedProducts);
  const pageItems = data?.items ?? [];
  const allPageSelected =
    pageItems.length > 0 &&
    pageItems.every((item) => Boolean(selectedProducts[item.id]));

  function toggleProductSelection(product: Variant) {
    setSelectedProducts((current) => {
      if (current[product.id]) {
        const next = { ...current };
        delete next[product.id];
        return next;
      }
      return { ...current, [product.id]: product };
    });
    setPrintCopies((current) =>
      current[product.id] ? current : { ...current, [product.id]: '1' },
    );
  }

  function toggleAllOnPage() {
    if (!pageItems.length) return;
    if (allPageSelected) {
      setSelectedProducts((current) => {
        const next = { ...current };
        for (const item of pageItems) delete next[item.id];
        return next;
      });
      return;
    }
    setSelectedProducts((current) => {
      const next = { ...current };
      for (const item of pageItems) next[item.id] = item;
      return next;
    });
    setPrintCopies((current) => {
      const next = { ...current };
      for (const item of pageItems) {
        if (!next[item.id]) next[item.id] = '1';
      }
      return next;
    });
  }

  function removeSelectedProduct(productId: string) {
    setSelectedProducts((current) => {
      const next = { ...current };
      delete next[productId];
      if (Object.keys(next).length === 0) {
        setBulkPrintOpen(false);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedProducts({});
    setPrintCopies({});
    setBulkPrintOpen(false);
  }

  const [printQueueNote, setPrintQueueNote] = useState('');

  async function sendLabelsToPrinter(
    items: Array<{ product: Variant; copies: number }>,
    labelSize: LabelSize = '30x20',
  ) {
    if (!shopId || !items.length) return;
    setPrintQueueNote('Отправка в очередь…');
    try {
      await api(`/shops/${shopId}/print-jobs`, {
        method: 'POST',
        body: {
          kind: 'label',
          payload: {
            labelSize,
            items: items.map(({ product, copies }) => ({
              variantId: product.id,
              name: product.name,
              barcode: product.shortBarcode || product.barcode,
              priceMinor: priceOf(product.salePriceMinor, product.unit),
              size: product.size,
              color: product.color,
              copies,
            })),
          },
        },
      });
      setPrintQueueNote('Отправлено на принтер ноутбука');
    } catch (err) {
      setPrintQueueNote(errorText(err));
    }
  }

  function stepPrintCopies(productId: string, delta: number) {
    setPrintCopies((current) => {
      const currentCount = normalizeLabelCopies(current[productId] ?? '1');
      const nextCount = Math.max(1, Math.min(100, currentCount + delta));
      return { ...current, [productId]: String(nextCount) };
    });
  }

  function isValidCode128(product: Variant) {
    try {
      encodeCode128B(product.shortBarcode || product.barcode);
      return true;
    } catch {
      return false;
    }
  }

  const totalLabelsToPrint = selectedList.reduce(
    (sum, product) =>
      sum + normalizeLabelCopies(printCopies[product.id] ?? '1'),
    0,
  );
  const canBulkPrint =
    selectedList.length > 0 && selectedList.every(isValidCode128);
  const activeFilterCount =
    (stockFilter !== 'all' ? 1 : 0) +
    (category ? 1 : 0) +
    (visibility !== 'all' ? 1 : 0) +
    (sort !== 'newest' ? 1 : 0);

  return (
    <>
      <div className="page-heading catalog-page-heading">
        <div>
          <p className="eyebrow">Каталог магазина</p>
          <div className="catalog-title-row">
            <h1>Товары</h1>
            <span className="catalog-count-pill">{data?.total ?? 0}</span>
          </div>
          <p className="muted">
            {data?.total ?? 0} товаров · цены и доступные остатки
          </p>
        </div>
        {role !== 'cashier' && (
          <div className="order-actions">
            <Link
              className="button secondary catalog-categories-btn"
              to="../categories"
            >
              Категории
            </Link>
            <Link className="button secondary" to="import">
              Импорт из Excel
            </Link>
            <Link className="primary button catalog-add-btn" to="new">
              Добавить товар
            </Link>
          </div>
        )}
      </div>
      <section className="panel catalog-panel">
        <div
          className="toolbar catalog-toolbar"
          style={{ flexWrap: 'wrap', gap: '0.75rem' }}
        >
          <div className="catalog-search-wrap">
            <label className="search-label" htmlFor="catalog-search-input">
              Поиск
            </label>
            <div className="catalog-search-row">
              <div className="catalog-search-input-group">
                <svg
                  className="catalog-search-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  id="catalog-search-input"
                  ref={searchInputRef}
                  type="search"
                  autoFocus={shouldKeepScannerFocus()}
                  autoComplete="off"
                  value={q}
                  placeholder="Поиск по названию или штрихкоду"
                  aria-label="Поиск"
                  onFocus={() => setScannerFocused(true)}
                  onBlur={() => setScannerFocused(false)}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setPage(1);
                    }
                  }}
                />
                {q && (
                  <button
                    type="button"
                    className="catalog-search-clear"
                    aria-label="Очистить поиск"
                    onClick={() => {
                      setQ('');
                      setPage(1);
                      searchInputRef.current?.focus();
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <button
                type="button"
                className={`catalog-scanner-btn${scannerFocused ? ' is-active' : ''}`}
                title="USB- или Bluetooth-сканер держит фокус ввода"
                aria-label="Фокус для сканера"
                onMouseDown={(e) => {
                  e.preventDefault();
                  searchInputRef.current?.focus({ preventScroll: true });
                }}
                onClick={() => {
                  searchInputRef.current?.focus({ preventScroll: true });
                  setScannerFocused(true);
                }}
              >
                <svg
                  className="catalog-scanner-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M4 5v14M7 5v14M11 5v14M14 5v14M17 5v14M20 5v14" />
                </svg>
                <span className="catalog-scanner-text">Сканер</span>
                <span
                  className={`pos-focus-dot${scannerFocused ? ' on' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                className="catalog-scanner-camera-btn"
                title="Сканировать камерой телефона"
                aria-label="Сканировать камерой"
                onClick={() => setCameraScannerOpen(true)}
              >
                <svg
                  className="catalog-scanner-camera-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  width="22"
                  height="22"
                >
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
              </button>
            </div>
          </div>
          <div className="catalog-mobile-controls-row">
            <div
              className="filter-group catalog-status-tabs"
              role="tablist"
              aria-label="Статус товаров"
            >
              {(
                [
                  ['all', 'Все'],
                  ['low', 'Мало'],
                  ['out', 'Нет в наличии'],
                  ['archived', 'Архив'],
                ] as const
              ).map(([key, label]) => {
                const selected =
                  key === 'archived'
                    ? archived
                    : !archived &&
                      (key === 'all'
                        ? stockFilter === 'all' || stockFilter === 'in_stock'
                        : stockFilter === key);
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={selected ? 'active' : undefined}
                    onClick={() => {
                      setArchived(key === 'archived');
                      setStockFilter(
                        key === 'low' || key === 'out' ? key : 'all',
                      );
                      if ((key === 'low' || key === 'out') && sort === 'newest')
                        setSort('stock-asc');
                      setPage(1);
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <select
              className="catalog-category-select"
              aria-label="Категория товаров"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Все категории</option>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`catalog-filters-trigger${activeFilterCount > 0 ? ' has-active' : ''}`}
              aria-expanded={filtersOpen}
              aria-controls="catalog-filters-sheet"
              onClick={() => setFiltersOpen(true)}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                width="16"
                height="16"
              >
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="7" y1="12" x2="17" y2="12" />
                <line x1="10" y1="18" x2="14" y2="18" />
              </svg>
              <span>Фильтры</span>
              {activeFilterCount > 0 && (
                <span className="catalog-filters-badge">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
          <div
            className={`catalog-filters-drawer${filtersOpen ? ' is-open' : ''}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setFiltersOpen(false);
            }}
          >
            <div
              id="catalog-filters-sheet"
              className="catalog-filters-sheet"
              role={filtersOpen ? 'dialog' : undefined}
              aria-modal={filtersOpen ? true : undefined}
              aria-label="Фильтры каталога"
            >
              <div className="catalog-filters-sheet-head">
                <strong>Фильтры</strong>
                <button
                  type="button"
                  className="catalog-filters-close"
                  aria-label="Закрыть фильтры"
                  onClick={() => setFiltersOpen(false)}
                >
                  ×
                </button>
              </div>
              <div className="catalog-filters-fields">
                <label>
                  Наличие
                  <select
                    value={stockFilter}
                    onChange={(e) => {
                      const nextStock = e.target.value as StockFilter;
                      setStockFilter(nextStock);
                      setPage(1);
                      if (
                        (nextStock === 'attention' ||
                          nextStock === 'low' ||
                          nextStock === 'out') &&
                        sort === 'newest'
                      ) {
                        setSort('stock-asc');
                      }
                    }}
                  >
                    <option value="all">Все остатки</option>
                    <option value="in_stock">В наличии (&gt; 0)</option>
                    <option value="attention">
                      Мало или нет в наличии (0–5 шт.)
                    </option>
                    <option value="low">Мало на складе (1–5 шт.)</option>
                    <option value="out">Нет в наличии (0 шт.)</option>
                  </select>
                </label>
                <label>
                  Категория
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">Все категории</option>
                    {categories.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.count})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Витрина и фото
                  <select
                    value={visibility}
                    onChange={(e) => {
                      setVisibility(e.target.value as VisibilityFilter);
                      setPage(1);
                    }}
                  >
                    <option value="all">Все карточки</option>
                    <option value="published">На витрине</option>
                    <option value="hidden">Скрытые</option>
                    <option value="no_photo">Без фото</option>
                  </select>
                </label>
                <label>
                  Сортировка
                  <select
                    value={sort}
                    onChange={(event) => {
                      setSort(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="newest">Сначала новые</option>
                    <option value="oldest">Сначала старые</option>
                    <option value="stock-asc">По остатку: сначала мало</option>
                    <option value="stock-desc">
                      По остатку: сначала много
                    </option>
                    <option value="name">Название А–Я</option>
                    <option value="name-desc">Название Я–А</option>
                    <option value="price-asc">Сначала дешевле</option>
                    <option value="price-desc">Сначала дороже</option>
                    <option value="popular">Часто продаются</option>
                  </select>
                </label>
              </div>
              <div className="catalog-filters-sheet-actions">
                {(q.trim() ||
                  archived ||
                  stockFilter !== 'all' ||
                  category ||
                  visibility !== 'all' ||
                  sort !== 'newest') && (
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => {
                      setQ('');
                      setArchived(false);
                      setStockFilter('all');
                      setCategory('');
                      setVisibility('all');
                      setSort('newest');
                      setPage(1);
                    }}
                  >
                    Сбросить
                  </button>
                )}
                <button
                  type="button"
                  className="button primary catalog-filters-apply"
                  onClick={() => setFiltersOpen(false)}
                >
                  Показать ({data?.total ?? 0})
                </button>
              </div>
            </div>
          </div>
          <span
            className="muted catalog-desktop-total"
            style={{ marginLeft: 'auto', alignSelf: 'center' }}
          >
            {data?.total ?? 0} товаров
          </span>
          <button
            type="button"
            className="secondary no-print catalog-desktop-refresh"
            disabled={loading}
            onClick={() => setRefreshTick((tick) => tick + 1)}
          >
            Обновить
          </button>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {loading && <p aria-live="polite">Загрузка…</p>}
        {selectedList.length > 0 && (
          <div
            className="catalog-bulk-bar no-print"
            role="region"
            aria-label="Массовые действия"
          >
            <span className="catalog-bulk-bar__count">
              Выбрано: <strong>{selectedList.length}</strong>
            </span>
            <span className="catalog-bulk-bar__names">
              {selectedList
                .slice(0, 3)
                .map((v) => v.name)
                .join(', ')}
              {selectedList.length > 3 ? '…' : ''}
            </span>
            <div className="catalog-bulk-bar__actions">
              <button
                type="button"
                className="primary"
                onClick={() => setBulkPrintOpen(true)}
              >
                Печать этикеток
              </button>
              <button
                type="button"
                className="secondary"
                onClick={clearSelection}
              >
                Снять выделение
              </button>
            </div>
          </div>
        )}
        {isMobile ? (
          <div className="catalog-mobile-list">
            {data?.items.map((v) => (
              <article
                key={v.id}
                className={`catalog-mobile-card${selectedProducts[v.id] ? ' is-selected' : ''}`}
              >
                <input
                  type="checkbox"
                  className="catalog-select-checkbox catalog-mobile-checkbox no-print"
                  aria-label={`Отметить ${v.name}`}
                  checked={Boolean(selectedProducts[v.id])}
                  onChange={() => toggleProductSelection(v)}
                />
                <ProductThumb photoUrl={v.photoUrl} name={v.name} />
                <div className="catalog-mobile-card-main">
                  <div className="catalog-mobile-card-title">
                    {role !== 'cashier' ? (
                      <Link to={v.id + '/edit'}>
                        <strong>{v.name}</strong>
                      </Link>
                    ) : (
                      <strong>{v.name}</strong>
                    )}
                    {(v.size || v.color) && (
                      <span className="muted">
                        {' '}
                        ({[v.size, v.color].filter(Boolean).join(', ')})
                      </span>
                    )}
                  </div>
                  <div className="catalog-mobile-card-meta">
                    <small className="code">{v.barcode}</small>
                    {v.archived && (
                      <span className="status-pill status-archived">
                        В архиве
                      </span>
                    )}
                  </div>
                </div>
                <div className="catalog-mobile-card-right">
                  <strong className="catalog-mobile-card-price">
                    {formatUnitPrice(v.salePriceMinor, v.unit)}
                  </strong>
                  <span
                    className={
                      'stock catalog-mobile-stock ' +
                      (v.available !== undefined && v.available > 0
                        ? v.available <= 5 * unitScale(v.unit)
                          ? 'low'
                          : ''
                        : 'empty')
                    }
                  >
                    {formatQuantity(v.available ?? 0, v.unit)}
                  </span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="table-wrap catalog-table">
            <table>
              <thead>
                <tr>
                  <th className="catalog-select-col no-print">
                    <input
                      type="checkbox"
                      className="catalog-select-checkbox"
                      aria-label="Выбрать все товары на странице"
                      checked={allPageSelected}
                      disabled={!pageItems.length}
                      onChange={toggleAllOnPage}
                    />
                  </th>
                  <th>Товар</th>
                  <th>Категория</th>
                  <th className="num">Цена</th>
                  {role !== 'cashier' && <th className="num">Закупка</th>}
                  {role !== 'cashier' && <th className="num">Наценка</th>}
                  <th className="num">Остаток</th>
                  <th>Витрина</th>
                  <th className="no-print">
                    <span className="visually-hidden">Этикетка</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((v) => {
                  const available = v.available ?? 0;
                  const margin =
                    v.lastPurchaseMinor && v.lastPurchaseMinor > 0
                      ? Math.round(
                          ((v.salePriceMinor - v.lastPurchaseMinor) /
                            v.lastPurchaseMinor) *
                            100,
                        )
                      : null;
                  const shop = publicationLabel(v);
                  return (
                    <tr
                      key={v.id}
                      className={
                        selectedProducts[v.id] ? 'catalog-row--selected' : ''
                      }
                    >
                      <td className="catalog-select-col no-print">
                        <input
                          type="checkbox"
                          className="catalog-select-checkbox"
                          aria-label={`Выбрать ${v.name}`}
                          checked={Boolean(selectedProducts[v.id])}
                          onChange={() => toggleProductSelection(v)}
                        />
                      </td>
                      <td>
                        <div
                          className="catalog-product-cell"
                          title={
                            v.createdAt
                              ? `Добавлен ${formatDate(v.createdAt)}`
                              : undefined
                          }
                        >
                          <ProductThumb photoUrl={v.photoUrl} name={v.name} />
                          <div className="catalog-product-info">
                            <div className="catalog-product-title">
                              {role !== 'cashier' ? (
                                <Link to={v.id + '/edit'}>
                                  <strong>{v.name}</strong>
                                </Link>
                              ) : (
                                <strong>{v.name}</strong>
                              )}
                              {(v.size || v.color) && (
                                <span className="muted">
                                  {' '}
                                  (
                                  {[v.size, v.color].filter(Boolean).join(', ')}
                                  )
                                </span>
                              )}
                              {v.archived && (
                                <span className="status-pill status-archived">
                                  В архиве
                                </span>
                              )}
                            </div>
                            <small className="code">{v.barcode}</small>
                          </div>
                        </div>
                      </td>
                      <td className="catalog-cat">{v.category || '—'}</td>
                      <td className="num catalog-price">
                        {formatUnitPrice(v.salePriceMinor, v.unit)}
                      </td>
                      {role !== 'cashier' && (
                        <td className="num catalog-muted">
                          {v.lastPurchaseMinor !== undefined
                            ? formatUnitPrice(v.lastPurchaseMinor, v.unit)
                            : '—'}
                        </td>
                      )}
                      {role !== 'cashier' && (
                        <td className="num catalog-margin">
                          {margin === null ? '—' : `${margin}%`}
                        </td>
                      )}
                      <td className="num">
                        <span
                          className={`catalog-stock-chip${available <= 0 ? ' out' : available <= 5 * unitScale(v.unit) ? ' low' : ''}`}
                          title={
                            v.reserved
                              ? `В резерве: ${formatQuantity(v.reserved, v.unit)}`
                              : undefined
                          }
                        >
                          {available <= 0
                            ? 'Нет'
                            : formatQuantity(available, v.unit)}
                        </span>
                      </td>
                      <td className={`catalog-web ${shop.tone}`}>
                        {shop.label}
                      </td>
                      <td className="no-print">
                        <button
                          type="button"
                          className="catalog-barcode-btn"
                          onClick={() => setBarcodeProduct(v)}
                        >
                          <span>Штрихкод</span>
                          {(v.labelPrintCount ?? 0) > 0 && (
                            <span
                              className="catalog-barcode-count-badge"
                              title={`Напечатано этикеток: ${v.labelPrintCount}`}
                            >
                              {v.labelPrintCount}
                            </span>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !error && !data?.items.length && (
          <p className="empty-state">
            {archived
              ? 'В архиве нет товаров.'
              : 'Товаров пока нет. Добавьте первую позицию.'}
          </p>
        )}
        {data && (
          <Pagination
            page={page}
            total={data.total}
            size={data.pageSize}
            busy={loading}
            onPage={setPage}
          />
        )}
      </section>
      {barcodeProduct && (
        <div
          className="barcode-dialog-backdrop"
          role="presentation"
          onClick={() => setBarcodeProduct(null)}
        >
          <section
            className="barcode-dialog panel"
            role="dialog"
            aria-modal="true"
            aria-label={`Этикетка: ${barcodeProduct.name}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="barcode-dialog-heading">
              <h2>Этикетка товара</h2>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setBarcodeProduct(null)}
              >
                ×
              </button>
            </div>
            <BarcodeLabel
              product={barcodeProduct}
              onPrint={(copies) => {
                const printedId = barcodeProduct.id;
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        items: prev.items.map((item) =>
                          item.id === printedId
                            ? {
                                ...item,
                                labelPrintCount:
                                  (item.labelPrintCount ?? 0) + copies,
                              }
                            : item,
                        ),
                      }
                    : prev,
                );
                void api(`/shops/${shopId}/variants/label-prints`, {
                  method: 'POST',
                  body: { items: [{ variantId: printedId, copies }] },
                }).catch(() => undefined);
              }}
            />
            <div
              className="no-print"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                marginTop: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  void sendLabelsToPrinter([
                    { product: barcodeProduct, copies: 1 },
                  ])
                }
              >
                На принтер ноутбука
              </button>
              {printQueueNote && (
                <span className="muted" role="status">
                  {printQueueNote}
                </span>
              )}
            </div>
          </section>
        </div>
      )}
      {cameraScannerOpen && (
        <div
          className="barcode-dialog-backdrop camera-scanner-backdrop"
          role="presentation"
          onClick={() => {
            setCameraScannerOpen(false);
            searchInputRef.current?.focus();
          }}
        >
          <div
            className="camera-scanner-modal panel"
            role="dialog"
            aria-modal="true"
            aria-label="Сканирование камерой"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="camera-scanner-modal__head">
              <h3>Сканировать камерой</h3>
              <button
                type="button"
                className="camera-scanner-modal__close"
                aria-label="Закрыть"
                onClick={() => {
                  setCameraScannerOpen(false);
                  searchInputRef.current?.focus();
                }}
              >
                ×
              </button>
            </div>
            <CameraScanner
              onScan={(code) => {
                setQ(code);
                setPage(1);
                setCameraScannerOpen(false);
                searchInputRef.current?.focus();
              }}
              onClose={() => {
                setCameraScannerOpen(false);
                searchInputRef.current?.focus();
              }}
            />
          </div>
        </div>
      )}
      {bulkPrintOpen && (
        <div
          className="barcode-dialog-backdrop"
          role="presentation"
          onClick={() => setBulkPrintOpen(false)}
        >
          <section
            className="barcode-dialog catalog-bulk-print-dialog panel"
            role="dialog"
            aria-modal="true"
            aria-label="Печать этикеток"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="barcode-dialog-heading no-print">
              <h2>Печать этикеток</h2>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setBulkPrintOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="catalog-bulk-print-controls no-print">
              <label>
                Размер этикетки
                <select
                  aria-label="Размер этикетки"
                  value={bulkLabelSize}
                  onChange={(event) =>
                    setBulkLabelSize(event.target.value as LabelSize)
                  }
                >
                  <option value="30x20">30 × 20 мм</option>
                  <option value="58x40">58 × 40 мм</option>
                </select>
              </label>
              <span className="muted">
                Всего этикеток: <strong>{totalLabelsToPrint}</strong>
              </span>
            </div>
            <div className="catalog-bulk-print-list no-print">
              {selectedList.map((product) => {
                const count = normalizeLabelCopies(
                  printCopies[product.id] ?? '1',
                );
                const valid = isValidCode128(product);
                return (
                  <div className="catalog-bulk-print-item" key={product.id}>
                    <div className="catalog-bulk-print-item__info">
                      <strong>{product.name}</strong>
                      {(product.size || product.color) && (
                        <span className="muted">
                          {' '}
                          (
                          {[product.size, product.color]
                            .filter(Boolean)
                            .join(', ')}
                          )
                        </span>
                      )}
                      <div className="catalog-bulk-print-item__meta">
                        <small className="code">
                          {product.shortBarcode || product.barcode}
                        </small>
                        <span className="muted">
                          {formatUnitPrice(
                            product.salePriceMinor,
                            product.unit,
                          )}
                        </span>
                      </div>
                      {!valid && (
                        <p className="error" style={{ margin: '4px 0 0' }}>
                          Штрихкод не поддерживается для Code 128
                        </p>
                      )}
                    </div>
                    <div className="catalog-bulk-print-item__controls">
                      <div className="catalog-qty-stepper">
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Уменьшить количество для ${product.name}`}
                          disabled={count <= 1}
                          onClick={() => stepPrintCopies(product.id, -1)}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          aria-label={`Количество этикеток для ${product.name}`}
                          value={printCopies[product.id] ?? '1'}
                          onChange={(event) => {
                            const cleaned = event.target.value
                              .replace(/\D/g, '')
                              .replace(/^0+(?=\d)/, '');
                            if (event.target.value !== cleaned) {
                              event.currentTarget.value = cleaned;
                            }
                            setPrintCopies((current) => ({
                              ...current,
                              [product.id]: cleaned,
                            }));
                          }}
                          onBlur={() =>
                            setPrintCopies((current) => ({
                              ...current,
                              [product.id]: String(
                                normalizeLabelCopies(
                                  current[product.id] ?? '1',
                                ),
                              ),
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Увеличить количество для ${product.name}`}
                          disabled={count >= 100}
                          onClick={() => stepPrintCopies(product.id, 1)}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        className="secondary catalog-bulk-print-item__remove"
                        aria-label={`Убрать ${product.name} из печати`}
                        onClick={() => removeSelectedProduct(product.id)}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {bulkLabelSize === '30x20' &&
              selectedList.some((product) =>
                isSmallLabelBarcodeDense(
                  product.shortBarcode || product.barcode,
                ),
              ) && (
                <p className="barcode-size-warning no-print">
                  Длинный штрихкод может плохо считываться на наклейке 30 × 20
                  мм. Используйте короткий код или этикетку 58 × 40 мм.
                </p>
              )}
            <div className="catalog-bulk-print-footer no-print">
              <button
                type="button"
                className="secondary"
                onClick={() => setBulkPrintOpen(false)}
              >
                Отмена
              </button>
              <button
                type="button"
                className="secondary"
                disabled={!canBulkPrint}
                onClick={() =>
                  void sendLabelsToPrinter(
                    selectedList.map((product) => ({
                      product,
                      copies: normalizeLabelCopies(
                        printCopies[product.id] ?? '1',
                      ),
                    })),
                    bulkLabelSize,
                  )
                }
              >
                На принтер ноутбука
              </button>
              <button
                type="button"
                className="primary"
                disabled={!canBulkPrint}
                onClick={() => window.print()}
              >
                Печать ({totalLabelsToPrint})
              </button>
            </div>
            {printQueueNote && (
              <p
                className="muted no-print"
                role="status"
                style={{ marginTop: '0.5rem' }}
              >
                {printQueueNote}
              </p>
            )}
            <LabelPrintPage size={bulkLabelSize} />
            <div className="catalog-bulk-print-sheet" aria-hidden="true">
              {selectedList.map((product) => (
                <div className="selected-label" key={product.id}>
                  <BarcodeLabel
                    product={product}
                    copies={normalizeLabelCopies(
                      printCopies[product.id] ?? '1',
                    )}
                    hidePrintButton
                    size={bulkLabelSize}
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function publicationLabel(v: Variant) {
  if (v.publicationStatus === 'pending')
    return { label: 'Ожидает проверки', tone: 'pending' };
  if (v.published && v.publicationStatus !== 'unpublished')
    return { label: 'На витрине', tone: 'live' };
  return { label: 'Не опубликован', tone: 'off' };
}
