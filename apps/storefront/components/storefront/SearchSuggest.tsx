'use client';

import {
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  formatSom,
  type Page,
  type Product,
  type Store,
} from '../../lib/public-api';
import { getStoreOpenStatus } from '../../lib/store-hours';
import Icon from './Icon';
import ProductPhoto from './ProductPhoto';

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

type Option =
  | { kind: 'category'; key: string; href: string; label: string }
  | { kind: 'store'; key: string; href: string; store: Store }
  | { kind: 'product'; key: string; href: string; product: Product };

type Groups = {
  categories: Option[];
  stores: Option[];
  products: Option[];
};

const EMPTY: Groups = { categories: [], stores: [], products: [] };

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Suggest request failed');
  return response.json() as Promise<T>;
}

/** Shows `text` with the first occurrence of `query` in bold. */
function Highlight({ text, query }: { text: string; query: string }) {
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index < 0 || !query) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <strong>{text.slice(index, index + query.length)}</strong>
      {text.slice(index + query.length)}
    </>
  );
}

function SearchSuggestInner({ categories }: { categories: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const city = searchParams.get('city') || '';
  const [value, setValue] = useState(searchParams.get('q') || '');
  const [groups, setGroups] = useState<Groups>(EMPTY);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;

  const options = [...groups.categories, ...groups.stores, ...groups.products];
  const optionId = (index: number) => `${baseId}-option-${index}`;
  const query = value.trim();

  useEffect(() => {
    setValue(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    if (query.length < MIN_CHARS) {
      setGroups(EMPTY);
      setActive(-1);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const needle = query.toLowerCase();
      const encoded = encodeURIComponent(query.slice(0, 128));
      const [storesResult, productsResult] = await Promise.allSettled([
        fetchJson<Page<Store>>(
          `/api/public/stores?q=${encoded}&pageSize=3`,
          controller.signal,
        ),
        fetchJson<Page<Product>>(
          `/api/public/products?q=${encoded}&pageSize=3` +
            (city ? `&city=${encodeURIComponent(city)}` : ''),
          controller.signal,
        ),
      ]);
      if (controller.signal.aborted) return;
      const stores =
        storesResult.status === 'fulfilled' &&
        Array.isArray(storesResult.value?.items)
          ? storesResult.value.items.slice(0, 3)
          : [];
      const products =
        productsResult.status === 'fulfilled' &&
        Array.isArray(productsResult.value?.items)
          ? productsResult.value.items.slice(0, 3)
          : [];
      setGroups({
        categories: categories
          .filter((c) => c.toLowerCase().includes(needle))
          .slice(0, 4)
          .map((c) => ({
            kind: 'category',
            key: 'c:' + c,
            href: `/?category=${encodeURIComponent(c)}#catalog`,
            label: c,
          })),
        stores: stores.map((store) => ({
          kind: 'store',
          key: 's:' + store.slug,
          href: '/shop/' + store.slug,
          store,
        })),
        products: products.map((product) => ({
          kind: 'product',
          key: 'p:' + product.id,
          href: `/shop/${product.store.slug}/products/${product.id}`,
          product,
        })),
      });
      setActive(-1);
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, categories, city]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const expanded = open && query.length >= MIN_CHARS && options.length > 0;

  function go(option: Option) {
    setOpen(false);
    router.push(option.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      if (expanded) event.preventDefault();
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!options.length || query.length < MIN_CHARS) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      event.preventDefault();
      go(options[active]);
    }
  }

  let index = -1;
  const renderGroup = (title: string, items: Option[]) => {
    if (!items.length) return null;
    const groupId = `${baseId}-${title}`;
    return (
      <div role="group" aria-labelledby={groupId} className="sf-suggest__group">
        <span id={groupId} className="sf-suggest__title" role="presentation">
          {title}
        </span>
        {items.map((option) => {
          index += 1;
          const current = index;
          const status =
            option.kind === 'store' ? getStoreOpenStatus(option.store) : null;
          return (
            <div
              key={option.key}
              id={optionId(current)}
              role="option"
              aria-selected={active === current}
              className="sf-suggest__option"
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => go(option)}
              onPointerEnter={() => setActive(current)}
            >
              {option.kind === 'category' && (
                <>
                  <Icon name="grid" width={18} height={18} />
                  <span className="sf-suggest__text">
                    <Highlight text={option.label} query={query} />
                  </span>
                </>
              )}
              {option.kind === 'store' && (
                <>
                  <span className="sf-suggest__mono" aria-hidden="true">
                    {option.store.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="sf-suggest__text">
                    <Highlight text={option.store.name} query={query} />
                  </span>
                  {status && (
                    <span
                      className={
                        status.isOpen
                          ? 'sf-suggest__meta sf-suggest__meta--open'
                          : 'sf-suggest__meta'
                      }
                    >
                      {status.isOpen ? 'Открыто' : 'Закрыто'}
                    </span>
                  )}
                </>
              )}
              {option.kind === 'product' && (
                <>
                  <span className="sf-suggest__thumb" aria-hidden="true">
                    <ProductPhoto
                      src={option.product.photoUrl}
                      alt=""
                      category={option.product.category}
                    />
                  </span>
                  <span className="sf-suggest__text">
                    <Highlight text={option.product.name} query={query} />
                  </span>
                  <strong className="sf-suggest__price">
                    {formatSom(option.product.salePriceMinor)}
                  </strong>
                </>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="sf-search" ref={rootRef}>
      <form action="/" className="sf-search__form" role="search">
        {city && <input type="hidden" name="city" value={city} />}
        <Icon
          name="search"
          width={18}
          height={18}
          className="sf-search__icon"
        />
        <input
          type="search"
          name="q"
          maxLength={128}
          aria-label="Поиск товаров"
          placeholder="Найти товары, магазины, категории..."
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listboxId}
          aria-activedescendant={
            expanded && active >= 0 ? optionId(active) : undefined
          }
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className="sf-search__submit">
          Найти
        </button>
      </form>
      <div
        id={listboxId}
        role="listbox"
        aria-label="Подсказки поиска"
        className="sf-suggest"
        hidden={!expanded}
      >
        {renderGroup('Категории', groups.categories)}
        {renderGroup('Магазины', groups.stores)}
        {renderGroup('Товары', groups.products)}
      </div>
    </div>
  );
}

function PlainSearch() {
  return (
    <div className="sf-search">
      <form action="/" className="sf-search__form" role="search">
        <Icon
          name="search"
          width={18}
          height={18}
          className="sf-search__icon"
        />
        <input
          type="search"
          name="q"
          maxLength={128}
          aria-label="Поиск товаров"
          placeholder="Найти товары, магазины, категории..."
        />
        <button type="submit" className="sf-search__submit">
          Найти
        </button>
      </form>
    </div>
  );
}

/** Header search with grouped suggestions; plain GET form without JS. */
export default function SearchSuggest({
  categories,
}: {
  categories: string[];
}) {
  return (
    <Suspense fallback={<PlainSearch />}>
      <SearchSuggestInner categories={categories} />
    </Suspense>
  );
}
