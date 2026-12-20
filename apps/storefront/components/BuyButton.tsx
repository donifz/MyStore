'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button, Alert } from './ui';
import type { Product } from '../lib/public-api';
import { useCart } from './CartProvider';
import Icon from './storefront/Icon';
import { buildProductWhatsAppUrl } from '../lib/whatsapp';

export default function BuyButton({
  product,
  compact = false,
  iconOnly = false,
  card = false,
}: {
  product: Product;
  compact?: boolean;
  iconOnly?: boolean;
  /** Full-width card action that turns into a «− N в корзине +» stepper. */
  card?: boolean;
}) {
  const c = useCart(),
    router = useRouter(),
    [added, setAdded] = useState(false),
    [quantity, setQuantity] = useState(1),
    [localError, setLocalError] = useState('');

  const whatsAppUrl = buildProductWhatsAppUrl({
    phone: product.store.phone,
    productName: product.name,
    priceMinor: product.salePriceMinor,
    storeName: product.store.name,
    pageUrl: typeof window !== 'undefined' ? window.location.href : undefined,
  });

  const cartItem = c.ready
    ? c.items.find(
        (item) =>
          item.id === product.id && item.storeSlug === product.store.slug,
      )
    : undefined;
  const inCartQty = cartItem?.quantity ?? 0;
  const inCart = inCartQty > 0;
  const pending = Boolean(
    c.checkoutKey || c.state.attempts[product.store.slug],
  );

  if (pending) {
    return (
      <div
        className={
          card
            ? 'sf-buy-actions sf-buy-actions--card'
            : compact
              ? 'sf-buy-actions sf-buy-actions--compact'
              : 'sf-buy-actions'
        }
      >
        <Link className="sf-button sf-button--secondary" href="/cart">
          Проверить заказ
        </Link>
      </div>
    );
  }

  function add(now = false) {
    setLocalError('');
    if (inCartQty + quantity > product.available) {
      setLocalError('Выбрано больше, чем есть в наличии.');
      return;
    }
    if (c.add(product, false, quantity)) {
      setAdded(true);
      if (now) router.push('/checkout');
    } else if (!compact && c.error) {
      setLocalError(c.error);
    }
  }

  if (card) {
    if (product.available < 1) {
      return (
        <div className="sf-buy-actions sf-buy-actions--card">
          <button
            type="button"
            className="sf-card-add"
            aria-label="Нет в наличии"
            title="Нет в наличии"
            disabled
          >
            <Icon name="plus" width={20} height={20} />
          </button>
        </div>
      );
    }
    if (!inCart) {
      return (
        <div className="sf-buy-actions sf-buy-actions--card">
          <button
            type="button"
            className="sf-card-add"
            aria-label="В корзину"
            title="В корзину"
            disabled={!c.ready}
            onClick={() => {
              setLocalError('');
              if (!c.add(product, false, 1) && c.error) setLocalError(c.error);
            }}
          >
            <Icon name="plus" width={20} height={20} />
          </button>
          {localError && (
            <small className="sf-card-buy-error" role="alert">
              {localError}
            </small>
          )}
        </div>
      );
    }
    const atLimit = inCartQty >= product.available;
    return (
      <div className="sf-buy-actions sf-buy-actions--card sf-buy-actions--in-cart">
        <div className="sf-card-stepper sf-card-stepper--wide">
          <button
            type="button"
            className="sf-card-stepper-btn"
            aria-label={`Убрать одну штуку: ${product.name}`}
            onClick={() =>
              inCartQty <= 1
                ? c.remove(product.id)
                : c.quantity(product.id, inCartQty - 1)
            }
          >
            <Icon name="minus" width={18} height={18} />
          </button>
          <Link
            href="/cart"
            className="sf-card-stepper-val"
            aria-label={`В корзине ${inCartQty} шт. Перейти в корзину`}
          >
            <span aria-live="polite">{inCartQty}</span>
            <span className="sf-card-stepper-unit">{' в корзине'}</span>
          </Link>
          <button
            type="button"
            className="sf-card-stepper-btn"
            aria-label={
              atLimit
                ? `Больше нет в наличии: ${product.name}`
                : `Добавить ещё одну: ${product.name}`
            }
            disabled={atLimit}
            onClick={() => c.quantity(product.id, inCartQty + 1)}
          >
            <Icon name="plus" width={18} height={18} />
          </button>
        </div>
      </div>
    );
  }

  if (compact) {
    const compactBtnClass = iconOnly
      ? 'sf-icon-cart-btn'
      : 'sf-full sf-icon-cart-btn';
    return (
      <div className="sf-buy-actions sf-buy-actions--compact">
        <div className="sf-buy-compact-wrap">
          {inCart ? (
            <Link
              href="/cart"
              className={`sf-button ${compactBtnClass} sf-icon-cart-btn--in-cart`}
              aria-label="В корзине, перейти в корзину"
              title="В корзине · перейти"
            >
              <Icon name="cart" width={18} height={18} />
            </Link>
          ) : (
            <Button
              variant="secondary"
              className={compactBtnClass}
              aria-label={
                product.available < 1 ? 'Товар закончился' : 'В корзину'
              }
              title={product.available < 1 ? 'Товар закончился' : 'В корзину'}
              disabled={!c.ready || product.available < 1}
              onClick={() => add()}
            >
              <Icon name="cart" width={18} height={18} />
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="sf-buy-actions">
      <div className="sf-buy-primary-row">
        {product.available > 0 && (
          <div className="sf-quantity">
            <button
              type="button"
              aria-label="Уменьшить количество"
              disabled={quantity <= 1}
              onClick={() => setQuantity((n) => n - 1)}
            >
              −
            </button>
            <input
              aria-label="Количество товара"
              type="number"
              min="1"
              max={product.available}
              value={quantity}
              onChange={(e) =>
                setQuantity(
                  Math.max(
                    1,
                    Math.min(product.available, Number(e.target.value) || 1),
                  ),
                )
              }
            />
            <button
              type="button"
              aria-label="Увеличить количество"
              disabled={quantity >= product.available}
              onClick={() => setQuantity((n) => n + 1)}
            >
              +
            </button>
          </div>
        )}
        <Button
          className={iconOnly ? 'sf-icon-cart-btn' : 'sf-full'}
          aria-label={iconOnly ? 'В корзину' : undefined}
          disabled={
            !c.ready || product.available < 1 || inCartQty >= product.available
          }
          onClick={() => add()}
        >
          <Icon name="cart" width={18} height={18} />
          {!iconOnly &&
            (product.available < 1
              ? 'Нет в наличии'
              : inCartQty >= product.available
                ? 'Уже в корзине'
                : added
                  ? 'Добавить ещё'
                  : 'В корзину')}
        </Button>
      </div>
      {whatsAppUrl && product.available > 0 && (
        <a
          href={whatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="sf-whatsapp-btn"
          aria-label="Заказать в WhatsApp"
        >
          <Icon name="whatsapp" width={18} height={18} />
          Заказать в WhatsApp
        </a>
      )}
      {(added || inCart) && (
        <div role="status">
          <Link className="sf-added" href="/cart">
            Добавлено · Перейти в корзину
          </Link>
        </div>
      )}
      {localError && <Alert variant="error">{localError}</Alert>}
    </div>
  );
}
