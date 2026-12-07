'use client';
import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  cleanCatalogParams,
  pluralizeProducts,
  query,
  CustomAttribute,
  Search,
  type MainCategory,
} from '../../lib/public-api';
import { catalogHref } from '../../lib/catalog-links';
import { Input, Select, Checkbox, Button } from '../ui';
import Icon from './Icon';

const STORE_SIDEBAR_CATS = [
  { name: 'Конструкторы', count: 142, icon: 'box' },
  { name: 'Робототехника', count: 48, icon: 'bolt' },
  { name: 'Развивающие', count: 96, icon: 'sparkles' },
  { name: 'Настольные игры', count: 58, icon: 'grid' },
  { name: 'Машинки и транспорт', count: 74, icon: 'truck' },
  { name: 'Куклы и фигурки', count: 52, icon: 'heart' },
];

const RATING_OPTIONS = [
  { label: '4,5 и выше', value: '4.5' },
  { label: '4,0 и выше', value: '4.0' },
  { label: '3,5 и выше', value: '3.5' },
];

const SLIDER_MIN = 0;
const SLIDER_MAX = 10000;

export default function CatalogFilters({
  filter: f,
  categories,
  mainCategories = [],
  activeMain,
  slug,
  customAttributes = [],
  search = {},
}: {
  filter: ReturnType<typeof query>;
  categories: string[];
  mainCategories?: MainCategory[];
  activeMain?: MainCategory;
  slug?: string;
  customAttributes?: CustomAttribute[];
  search?: Search;
}) {
  const router = useRouter();
  const isStore = Boolean(slug);
  const basePath = slug ? '/shop/' + slug : '/';
  const safeCustomAttributes = Array.isArray(customAttributes)
    ? customAttributes
    : [];

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    categories: true,
    price: true,
    stock: true,
    rating: false,
  });
  const [selectedRating, setSelectedRating] = useState<string>(
    f.minRating ?? '',
  );

  const [minPriceStr, setMinPriceStr] = useState<string>(f.minPrice ?? '');
  const [maxPriceStr, setMaxPriceStr] = useState<string>(f.maxPrice ?? '');

  const parsedMin = Number(minPriceStr);
  const parsedMax = Number(maxPriceStr);
  const sliderMinVal =
    minPriceStr !== '' && Number.isFinite(parsedMin)
      ? Math.max(SLIDER_MIN, Math.min(parsedMin, SLIDER_MAX))
      : 100;
  const sliderMaxVal =
    maxPriceStr !== '' && Number.isFinite(parsedMax)
      ? Math.max(sliderMinVal, Math.min(parsedMax, SLIDER_MAX))
      : 10000;

  const leftPercent =
    ((sliderMinVal - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
  const rightPercent =
    ((sliderMaxVal - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;

  const initialCategory = activeMain?.id ?? f.category;

  function toggleSection(key: string) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const raw = new URLSearchParams();
    for (const [key, val] of formData.entries()) {
      if (typeof val === 'string') raw.append(key, val);
    }
    // Subcategories belong to one category; drop them when it changes.
    if ((raw.get('category') || '') !== initialCategory)
      raw.delete('subcategory');
    const clean = cleanCatalogParams(raw);
    if (!isStore && !clean.has('inStock') && clean.size === 0) {
      clean.set('inStock', 'false');
    }
    const qs = clean.toString();
    router.push(qs ? `${basePath}?${qs}#catalog` : `${basePath}#catalog`);
  }

  return (
    <form
      className={isStore ? 'sf-filters sf-filters--store' : 'sf-filters'}
      action={basePath}
      method="get"
      onSubmit={handleSubmit}
    >
      <Link
        href={slug ? '/shop/' + slug : '/?inStock=false#catalog'}
        rel={slug ? undefined : 'nofollow'}
        className="sf-filter-reset-top"
        onClick={() => {
          setMinPriceStr('');
          setMaxPriceStr('');
          setSelectedRating('');
        }}
      >
        Сбросить
      </Link>
      {isStore && (
        <div className="sf-sidebar-categories sf-sidebar-categories--store">
          <button
            type="button"
            className="sf-filter-group-head sf-filter-group-toggle"
            aria-expanded={openSections.categories}
            onClick={() => toggleSection('categories')}
          >
            <span className="sf-field__label">Категории</span>
            <Icon
              name="chevronDown"
              width={15}
              height={15}
              className={openSections.categories ? 'sf-chevron-up' : ''}
            />
          </button>
          {openSections.categories && (
            <div className="sf-sidebar-cat-list">
              <Link
                href={`/shop/${slug}#catalog`}
                className={`sf-store-nav-cat ${!f.category ? 'sf-store-nav-cat--active' : ''}`}
              >
                <Icon name="grid" width={16} height={16} />
                <span className="sf-sidebar-cat-name">Все товары</span>
                <small className="sf-sidebar-cat-count">624</small>
              </Link>
              {STORE_SIDEBAR_CATS.map((item) => (
                <Link
                  key={item.name}
                  href={`/shop/${slug}?category=${encodeURIComponent(item.name)}#catalog`}
                  rel="nofollow"
                  className={`sf-store-nav-cat ${f.category === item.name ? 'sf-store-nav-cat--active' : ''}`}
                >
                  <Icon name={item.icon} width={16} height={16} />
                  <span className="sf-sidebar-cat-name">{item.name}</span>
                  <small className="sf-sidebar-cat-count">{item.count}</small>
                </Link>
              ))}
              <Link
                href={`/catalog`}
                className="sf-store-nav-cat sf-store-nav-cat--more"
              >
                <span className="sf-dots-glyph" aria-hidden="true">
                  •••
                </span>
                <span className="sf-sidebar-cat-name">Ещё категории</span>
                <Icon name="chevronRight" width={14} height={14} />
              </Link>
            </div>
          )}
        </div>
      )}
      <div className="sf-price-filter-group">
        <button
          type="button"
          className="sf-filter-group-head sf-filter-group-toggle"
          aria-expanded={openSections.price}
          onClick={() => toggleSection('price')}
        >
          <span className="sf-field__label">Цена, сом</span>
          <Icon
            name="chevronDown"
            width={15}
            height={15}
            className={openSections.price ? 'sf-chevron-up' : ''}
          />
        </button>
        {openSections.price && (
          <>
            <div className="sf-price-range">
              <Input
                id="min-price"
                label="Цена от, сом"
                name="minPrice"
                type="number"
                min="0"
                step="1"
                placeholder="От 100"
                value={minPriceStr}
                onChange={(e) => setMinPriceStr(e.target.value)}
              />
              <Input
                id="max-price"
                label="До, сом"
                name="maxPrice"
                type="number"
                min="0"
                step="1"
                placeholder="До 10 000"
                value={maxPriceStr}
                onChange={(e) => setMaxPriceStr(e.target.value)}
              />
            </div>
            <div className="sf-dual-range-slider">
              <div className="sf-dual-range-track-bg" />
              <div
                className="sf-dual-range-track-fill"
                style={{
                  left: `${leftPercent}%`,
                  width: `${Math.max(0, rightPercent - leftPercent)}%`,
                }}
              />
              <input
                type="range"
                min={SLIDER_MIN}
                max={SLIDER_MAX}
                step={50}
                value={sliderMinVal}
                aria-label="Минимальная цена"
                className="sf-dual-range-input sf-dual-range-input--min"
                onChange={(e) => {
                  const next = Math.min(
                    Number(e.target.value),
                    sliderMaxVal - 50,
                  );
                  setMinPriceStr(String(Math.max(0, next)));
                }}
              />
              <input
                type="range"
                min={SLIDER_MIN}
                max={SLIDER_MAX}
                step={50}
                value={sliderMaxVal}
                aria-label="Максимальная цена"
                className="sf-dual-range-input sf-dual-range-input--max"
                onChange={(e) => {
                  const next = Math.max(
                    Number(e.target.value),
                    sliderMinVal + 50,
                  );
                  setMaxPriceStr(String(next));
                }}
              />
            </div>
          </>
        )}
      </div>
      {!isStore && (mainCategories.length > 0 || categories.length > 0) && (
        <div className="sf-sidebar-categories">
          <button
            type="button"
            className="sf-filter-group-head sf-filter-group-toggle"
            aria-expanded={openSections.categories}
            onClick={() => toggleSection('categories')}
          >
            <span className="sf-field__label">Категории</span>
            <Icon
              name="chevronDown"
              width={15}
              height={15}
              className={openSections.categories ? 'sf-chevron-up' : ''}
            />
          </button>
          {!openSections.categories &&
            f.subcategories.map((sub) => (
              <input key={sub} type="hidden" name="subcategory" value={sub} />
            ))}
          {openSections.categories &&
            (activeMain ? (
              <div className="sf-sidebar-cat-list">
                <Link
                  href={catalogHref('/', search, {
                    category: null,
                    subcategory: null,
                  })}
                  rel="nofollow"
                  className="sf-sidebar-back"
                >
                  <span aria-hidden="true">←</span> Все категории
                </Link>
                <p className="sf-sidebar-cat-current">{activeMain.name}</p>
                {activeMain.subcategories.length > 0 && (
                  <fieldset
                    // Remount when the URL changes, so a chip removal unticks.
                    key={f.subcategories.join('\u0000')}
                    className="sf-sidebar-subcats"
                  >
                    <legend className="sf-sr-only">
                      Подкатегории: {activeMain.name}
                    </legend>
                    {activeMain.subcategories.map((sub) => (
                      <label key={sub.name} className="sf-sidebar-subcat">
                        <input
                          type="checkbox"
                          name="subcategory"
                          value={sub.name}
                          defaultChecked={f.subcategories.includes(sub.name)}
                          onChange={(e) =>
                            e.currentTarget.form?.requestSubmit()
                          }
                        />
                        <span className="sf-sidebar-cat-name">{sub.name}</span>
                        <small
                          className="sf-sidebar-cat-count"
                          aria-hidden="true"
                        >
                          {sub.productCount}
                        </small>
                        <span className="sf-sr-only">
                          , {pluralizeProducts(sub.productCount)}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}
              </div>
            ) : mainCategories.length > 0 ? (
              <ul className="sf-sidebar-cat-list sf-sidebar-main-cats">
                {mainCategories.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={catalogHref('/', search, {
                        category: c.id,
                        subcategory: null,
                      })}
                      rel="nofollow"
                      className="sf-sidebar-cat-item"
                    >
                      <span className="sf-sidebar-cat-name">{c.name}</span>
                      <small
                        className="sf-sidebar-cat-count"
                        aria-hidden="true"
                      >
                        {c.productCount}
                      </small>
                      <span className="sf-sr-only">
                        , {pluralizeProducts(c.productCount)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="sf-sidebar-cat-list">
                <Link
                  href="/#catalog"
                  className={`sf-sidebar-cat-item ${!f.category ? 'sf-sidebar-cat-item--active' : ''}`}
                >
                  <span className="sf-sidebar-check" aria-hidden="true">
                    {!f.category ? '✓' : ''}
                  </span>
                  <span className="sf-sidebar-cat-name">Все категории</span>
                </Link>
                {categories.map((c) => (
                  <Link
                    key={c}
                    href={`/?category=${encodeURIComponent(c)}#catalog`}
                    rel="nofollow"
                    className={`sf-sidebar-cat-item ${f.category === c ? 'sf-sidebar-cat-item--active' : ''}`}
                  >
                    <span className="sf-sidebar-check" aria-hidden="true">
                      {f.category === c ? '✓' : ''}
                    </span>
                    <span className="sf-sidebar-cat-name">{c}</span>
                  </Link>
                ))}
              </div>
            ))}
        </div>
      )}
      <div
        className={
          isStore
            ? 'sf-filter-section sf-filter-section--stock-toggle'
            : `sf-filter-section ${!openSections.stock ? 'sf-filter-section--collapsed' : ''}`
        }
      >
        {isStore ? (
          <div className="sf-filter-group-head">
            <span className="sf-field__label">Только в наличии</span>
          </div>
        ) : (
          <button
            type="button"
            className="sf-filter-group-head sf-filter-group-toggle"
            aria-expanded={openSections.stock}
            onClick={() => toggleSection('stock')}
          >
            <span className="sf-field__label">Наличие</span>
            <Icon
              name="chevronDown"
              width={15}
              height={15}
              className={openSections.stock ? 'sf-chevron-up' : ''}
            />
          </button>
        )}
        {(isStore || openSections.stock) && (
          <Checkbox
            label="В наличии"
            name="inStock"
            value="true"
            defaultChecked={isStore ? true : f.inStock}
          />
        )}
      </div>
      {isStore &&
        safeCustomAttributes.map((attr) => {
          const sectionKey = `attr_${attr.key}`;
          const isOpen = openSections[sectionKey] ?? true;
          const paramName = `attr_${attr.key}`;
          const currentVal = search[paramName];
          const activeValues = Array.isArray(currentVal)
            ? currentVal
            : currentVal
              ? [currentVal]
              : [];

          return (
            <div
              key={attr.id}
              className={`sf-filter-section ${!isOpen ? 'sf-filter-section--collapsed' : ''}`}
            >
              <button
                type="button"
                className="sf-filter-group-head sf-filter-group-toggle"
                aria-expanded={isOpen}
                onClick={() => toggleSection(sectionKey)}
              >
                <span className="sf-field__label">{attr.name}</span>
                <Icon
                  name="chevronDown"
                  width={15}
                  height={15}
                  className={isOpen ? 'sf-chevron-up' : ''}
                />
              </button>
              {isOpen && (
                <div style={{ marginTop: '0.5rem' }}>
                  {attr.type === 'select' && (
                    <div className="sf-sidebar-cat-list">
                      {attr.options.map((opt) => {
                        const checked = activeValues.includes(opt);
                        return (
                          <label
                            key={opt}
                            className="sf-filter-checkbox-row"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              padding: '0.25rem 0',
                              fontSize: '0.875rem',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              name={paramName}
                              value={opt}
                              defaultChecked={checked}
                              onChange={(e) => {
                                const form = e.currentTarget.form;
                                if (form) form.requestSubmit();
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                  {attr.type === 'number' && (
                    <Input
                      id={`filter-attr-${attr.key}`}
                      label={attr.name}
                      type="number"
                      name={paramName}
                      defaultValue={
                        typeof currentVal === 'string' ? currentVal : ''
                      }
                      placeholder="Значение"
                    />
                  )}
                  {attr.type === 'string' && (
                    <Input
                      id={`filter-attr-${attr.key}`}
                      label={attr.name}
                      type="text"
                      name={paramName}
                      defaultValue={
                        typeof currentVal === 'string' ? currentVal : ''
                      }
                      placeholder="Значение"
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      {!isStore && (
        <div
          className={`sf-filter-section ${!openSections.rating ? 'sf-filter-section--collapsed' : ''}`}
        >
          <button
            type="button"
            className="sf-filter-group-head sf-filter-group-toggle"
            aria-expanded={openSections.rating}
            onClick={() => toggleSection('rating')}
          >
            <span className="sf-field__label">Рейтинг</span>
            <Icon
              name="chevronDown"
              width={15}
              height={15}
              className={openSections.rating ? 'sf-chevron-up' : ''}
            />
          </button>
          {openSections.rating && (
            <div className="sf-sidebar-cat-list">
              {RATING_OPTIONS.map((r) => {
                const active = selectedRating === r.value;
                return (
                  <button
                    key={r.label}
                    type="button"
                    className={`sf-sidebar-cat-item sf-sidebar-cat-btn ${active ? 'sf-sidebar-cat-item--active' : ''}`}
                    onClick={() =>
                      setSelectedRating((prev) =>
                        prev === r.value ? '' : r.value,
                      )
                    }
                  >
                    <span className="sf-sidebar-check" aria-hidden="true">
                      {active ? '✓' : ''}
                    </span>
                    <span className="sf-sidebar-cat-name">★ {r.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          {selectedRating && (
            <input type="hidden" name="minRating" value={selectedRating} />
          )}
        </div>
      )}
      <div className="sf-filter-section">
        <Input
          id="catalog-search"
          label="Поиск"
          name="q"
          defaultValue={f.q}
          maxLength={128}
          placeholder="Название, артикул или магазин"
        />
        <Select
          id="catalog-category"
          label="Категория"
          name="category"
          defaultValue={initialCategory}
        >
          <option value="">Все категории</option>
          {!isStore && mainCategories.length > 0 ? (
            <>
              {f.category && !activeMain && (
                <option value={f.category}>{f.category}</option>
              )}
              {mainCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </>
          ) : (
            <>
              {f.category && !categories.includes(f.category) && (
                <option>{f.category}</option>
              )}
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </>
          )}
        </Select>
        <Select
          id="catalog-sort"
          label="Сортировка"
          name="sort"
          defaultValue={f.sort}
        >
          <option value="name">По названию</option>
          <option value="newest">Сначала новые</option>
          <option value="price-asc">Сначала дешевле</option>
          <option value="price-desc">Сначала дороже</option>
        </Select>
        {f.city && <input type="hidden" name="city" value={f.city} />}
      </div>
      <div className="sf-filter-actions">
        <Button type="submit">Найти</Button>
      </div>
    </form>
  );
}
