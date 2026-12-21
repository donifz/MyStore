import { describe, expect, it } from 'vitest';
import { ApiError, errorText } from './client';
import { stockErrorText } from '../drafts/use-document';

describe('errorText for sale conflicts', () => {
  it('explains a stock shortage instead of a generic data change', () => {
    const error = new ApiError(409, 'Insufficient available stock', {
      message: 'Insufficient available stock',
      variantId: 'v1',
      available: 0,
    });
    expect(errorText(error)).toContain('Не хватает товара на складе');
    expect(errorText(error)).toContain('Не хватает товара на складе');
  });

  it('names the product and quantities from the receipt', () => {
    const error = new ApiError(409, 'Insufficient available stock', {
      variantId: 'v1',
      available: 1,
    });
    expect(
      stockErrorText(error, [
        {
          id: 'v1',
          name: 'Рюкзак City',
          barcode: '',
          quantity: 2,
          priceMinor: 37500,
        },
      ]),
    ).toBe(
      'Не хватает товара «Рюкзак City»: в чеке 2 шт., на складе 1 шт. Уменьшите количество или проведите приёмку.',
    );
    expect(stockErrorText(error, [])).toBeNull();
    expect(stockErrorText(new ApiError(409, 'Shift closed', {}), [])).toBe(
      null,
    );
  });

  it('keeps the price-change and closed-shift messages specific', () => {
    expect(
      errorText(
        new ApiError(409, 'Price changed', {
          variantId: 'v1',
          currentUnitPriceMinor: 100,
        }),
      ),
    ).toBe('Цена изменилась. Подтвердите новую цену.');
    expect(errorText(new ApiError(409, 'Shift closed', {}))).toBe(
      'Смена закрыта. Откройте смену и повторите.',
    );
    expect(errorText(new ApiError(409, 'Something else', {}))).toBe(
      'Данные изменились. Проверьте остаток и смену.',
    );
  });
});
