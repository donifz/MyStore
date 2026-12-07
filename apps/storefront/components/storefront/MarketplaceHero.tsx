'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { CSSProperties } from 'react';
import Link from 'next/link';
import type { Product, HeroSlide } from '../../lib/public-api';
import Icon from './Icon';
import ProductPhoto from './ProductPhoto';

// Slide gradients live in tokens.css as --sf-hero-grad-<name>.
const GRADIENTS = new Set([
  'blue',
  'indigo',
  'emerald',
  'amber',
  'rose',
  'purple',
]);

const DEFAULT_SLIDES: HeroSlide[] = [
  {
    sortOrder: 0,
    isActive: true,
    badge: 'МАРКЕТПЛЕЙС МАГАЗИНОВ',
    title: 'Товары рядом',
    subtitle: 'Смотрите наличие и забирайте в магазине',
    buttonText: 'Смотреть товары',
    buttonUrl: '#catalog',
    imageUrl: '/banners/banner-shops.jpg',
    bgGradient: 'blue',
  },
  {
    sortOrder: 2,
    isActive: true,
    badge: 'САМОВЫВОЗ И ДОСТАВКА',
    title: 'Забирайте в магазине',
    subtitle: 'Способы получения указаны в карточке каждого магазина',
    buttonText: 'Магазины рядом',
    buttonUrl: '/shops',
    imageUrl: '/banners/banner-delivery.jpg',
    bgGradient: 'emerald',
  },
];

export default function MarketplaceHero({
  products = [],
  shops = false,
  compact = false,
  slides,
}: {
  products?: Product[];
  shops?: boolean;
  compact?: boolean;
  slides?: HeroSlide[];
}) {
  const activeSlides = (
    slides && slides.length > 0 ? slides : DEFAULT_SLIDES
  ).filter((s) => s.isActive !== false);
  const slideList = activeSlides.length > 0 ? activeSlides : DEFAULT_SLIDES;

  if (compact) return <HeroCarousel slides={slideList} />;

  // Non-compact (full page / shops view)
  const photos = products.filter((p) => p.photoUrl).slice(0, 3);
  return (
    <div className="sf-hero-layout">
      <section className="sf-market-hero">
        <div className="sf-market-hero-copy">
          <p className="sf-eyebrow">
            {shops
              ? 'Локальный бизнес. Большой выбор.'
              : 'Покупайте у местных магазинов'}
          </p>
          <h1>
            {shops ? (
              <>
                Магазины рядом.
                <br />
                <em>Находки для вас.</em>
              </>
            ) : (
              <>
                Товары рядом
                <br />
                <em>от разных магазинов</em>
              </>
            )}
          </h1>
          <p>
            {shops
              ? 'Знакомьтесь с продавцами вашего города, смотрите ассортимент и выбирайте удобный способ получения.'
              : 'Всё, что нужно, — в одном месте. Выбирайте, сравнивайте цены и заказывайте у магазинов рядом.'}
          </p>
          <Link
            className="sf-button sf-button--primary"
            href={shops ? '#shops' : '#catalog'}
          >
            {shops ? 'Выбрать магазин' : 'Перейти к товарам'}
            <Icon name="arrow" />
          </Link>
        </div>
        <div className="sf-market-art" aria-hidden="true">
          <div className="sf-art-orbit" />
          <div className="sf-shopping-bag">
            <span>
              <Icon name="bag" width={54} height={54} />
            </span>
            <strong>MyStore</strong>
            <small>Хорошие находки рядом</small>
          </div>
          {!photos.length ? (
            <div className="sf-art-showcase">
              <div className="sf-art-chip sf-art-chip--1">
                <span className="sf-art-chip-icon">
                  <Icon name="shop" width={16} height={16} />
                </span>
                <div>
                  <strong>Реальные магазины</strong>
                  <small>Витрины вашего города</small>
                </div>
              </div>
              <div className="sf-art-chip sf-art-chip--2">
                <span className="sf-art-chip-icon">
                  <Icon name="box" width={16} height={16} />
                </span>
                <div>
                  <strong>Честный остаток</strong>
                  <small>Данные из кассы</small>
                </div>
              </div>
              <div className="sf-art-chip sf-art-chip--3">
                <span className="sf-art-chip-icon">
                  <Icon name="truck" width={16} height={16} />
                </span>
                <div>
                  <strong>Быстрое получение</strong>
                  <small>Самовывоз и доставка</small>
                </div>
              </div>
            </div>
          ) : (
            photos.map((p, i) => (
              <div key={p.id} className={`sf-art-product sf-art-product--${i}`}>
                <ProductPhoto src={p.photoUrl} alt="" />
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

const AUTOPLAY_MS = 6000;

function slideBackground(slide: HeroSlide) {
  const overlay = slide.hideOverlay
    ? ''
    : 'linear-gradient(var(--sf-overlay), var(--sf-overlay)), ';
  const desktop = slide.imageUrl
    ? `${overlay}url("${slide.imageUrl}")`
    : undefined;
  const mobile = slide.mobileImageUrl
    ? `${overlay}url("${slide.mobileImageUrl}")`
    : desktop;
  if (!desktop && !mobile) return undefined;
  return {
    '--sf-hero-bg-desktop': desktop || mobile,
    '--sf-hero-bg-mobile': mobile,
  } as CSSProperties;
}

function HeroSlideView({
  slide,
  active,
  index,
  total,
}: {
  slide: HeroSlide;
  active: boolean;
  index: number;
  total: number;
}) {
  const hasImage = Boolean(slide.imageUrl || slide.mobileImageUrl);
  const gradient =
    slide.bgGradient && GRADIENTS.has(slide.bgGradient) ? slide.bgGradient : '';
  const onlyImage = Boolean(slide.onlyImage) && hasImage;
  const hideOverlay = Boolean(slide.hideOverlay);
  const lightText = (hasImage || Boolean(gradient)) && !hideOverlay;
  const style = slideBackground(slide);
  const classes = [
    'sf-home-hero',
    'sf-hero-slide',
    active ? 'sf-hero-slide--active' : '',
    gradient && !hasImage ? `sf-hero-slide--${gradient}` : '',
    lightText ? 'sf-home-hero--light-text' : '',
    onlyImage ? 'sf-home-hero--only-image' : '',
    hideOverlay ? 'sf-home-hero--no-overlay' : '',
    hasImage ? 'sf-home-hero--has-image' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={classes}
      style={style}
      data-has-custom-bg={Boolean(style)}
      data-has-image={hasImage}
      role="group"
      aria-roledescription="слайд"
      aria-label={`${index + 1} из ${total}${slide.title ? ': ' + slide.title : ''}`}
    >
      {onlyImage ? (
        <Link
          href={slide.buttonUrl || '#catalog'}
          className="sf-home-hero__pure-link"
          aria-label={slide.title || 'Перейти к покупкам'}
          tabIndex={active ? undefined : -1}
        />
      ) : (
        <div className="sf-home-hero__copy">
          {slide.badge && <span className="sf-hero-tag">{slide.badge}</span>}
          {slide.title && (
            <h2 className="sf-hero-slide__title">{slide.title}</h2>
          )}
          {slide.subtitle && <p>{slide.subtitle}</p>}
          {slide.buttonText && slide.buttonUrl && (
            <Link
              className="sf-button sf-button--primary"
              href={slide.buttonUrl}
            >
              {slide.buttonText} <Icon name="arrow" width={18} height={18} />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Promo carousel. Desktop: one slide with pause/play, dots and a counter;
 * autoplay stops on hover/focus and never starts with reduced motion.
 * Phone (≤768px): a scroll-snap strip where the next slide peeks in.
 */
function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const total = slides.length;
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const autoplayAllowed = useRef(false);

  useEffect(() => {
    if (current >= total) setCurrent(0);
  }, [current, total]);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const phone = window.matchMedia('(max-width: 768px)');
    const sync = () => {
      autoplayAllowed.current = !reduce.matches && !phone.matches;
      setPlaying(autoplayAllowed.current && total > 1);
    };
    sync();
    reduce.addEventListener('change', sync);
    phone.addEventListener('change', sync);
    return () => {
      reduce.removeEventListener('change', sync);
      phone.removeEventListener('change', sync);
    };
  }, [total]);

  useEffect(() => {
    if (!playing || held || total <= 1) return;
    const timer = window.setInterval(
      () => setCurrent((i) => (i + 1) % total),
      AUTOPLAY_MS,
    );
    return () => window.clearInterval(timer);
  }, [playing, held, total]);

  const goTo = useCallback(
    (index: number) => {
      const next = (index + total) % total;
      setCurrent(next);
      const title = slides[next]?.title;
      setAnnouncement(
        `Слайд ${next + 1} из ${total}${title ? ': ' + title : ''}`,
      );
    },
    [slides, total],
  );

  return (
    <section
      className="sf-hero-carousel"
      role="region"
      aria-roledescription="карусель"
      aria-label="Промо-баннеры"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setHeld(false);
      }}
    >
      <div className="sf-hero-carousel__track">
        {slides.map((slide, index) => (
          <HeroSlideView
            key={slide.id || index}
            slide={slide}
            active={index === current}
            index={index}
            total={total}
          />
        ))}
      </div>
      {total > 1 && (
        <>
          <button
            type="button"
            className="sf-hero-carousel-btn sf-hero-carousel-btn--prev"
            aria-label="Предыдущий слайд"
            onClick={() => goTo(current - 1)}
          >
            <Icon name="chevronLeft" width={18} height={18} />
          </button>
          <button
            type="button"
            className="sf-hero-carousel-btn sf-hero-carousel-btn--next"
            aria-label="Следующий слайд"
            onClick={() => goTo(current + 1)}
          >
            <Icon name="chevronRight" width={18} height={18} />
          </button>
          <div className="sf-hero-controls">
            <button
              type="button"
              className="sf-hero-controls__toggle"
              aria-label={
                playing ? 'Остановить автопрокрутку' : 'Включить автопрокрутку'
              }
              onClick={() => setPlaying((value) => !value)}
            >
              <Icon name={playing ? 'pause' : 'play'} width={14} height={14} />
            </button>
            <div className="sf-hero-controls__dots">
              {slides.map((slide, index) => (
                <button
                  key={slide.id || index}
                  type="button"
                  className={
                    index === current
                      ? 'sf-hero-controls__dot sf-hero-controls__dot--active'
                      : 'sf-hero-controls__dot'
                  }
                  aria-label={`Слайд ${index + 1}`}
                  aria-current={index === current ? 'true' : undefined}
                  onClick={() => goTo(index)}
                />
              ))}
            </div>
            <span className="sf-hero-controls__count" aria-hidden="true">
              {current + 1} / {total}
            </span>
          </div>
          <p className="sf-sr-only" aria-live="polite" aria-atomic="true">
            {announcement}
          </p>
        </>
      )}
    </section>
  );
}
