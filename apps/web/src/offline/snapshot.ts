import type { Variant } from '../api/types';

/** Last known data a till needs when the connection is lost. */
type Kind = 'session' | 'shift' | 'catalog';
const PREFIX = 'mystore:offline:';
const keyOf = (kind: Kind, id: string) => `${PREFIX}${kind}:${id}`;

export function remember(kind: Kind, id: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(keyOf(kind, id));
    else localStorage.setItem(keyOf(kind, id), JSON.stringify(value));
  } catch {
    /* A full storage only means less works offline. */
  }
}
export function recall<T>(kind: Kind, id: string): T | null {
  try {
    const raw = localStorage.getItem(keyOf(kind, id));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
/** Signing out forgets everything except sales that still have to be sent. */
export function forgetSnapshots() {
  for (const key of Object.keys(localStorage))
    if (key.startsWith(PREFIX)) localStorage.removeItem(key);
}

/** The request never got an answer: no network, or it timed out. */
export const isNetworkError = (error: unknown) =>
  error instanceof TypeError ||
  (error instanceof DOMException &&
    ['TimeoutError', 'AbortError', 'NetworkError'].includes(error.name));

export type OfflineProduct = Pick<
  Variant,
  | 'id'
  | 'name'
  | 'barcode'
  | 'shortBarcode'
  | 'sku'
  | 'category'
  | 'unit'
  | 'salePriceMinor'
  | 'available'
>;
export function offlineByBarcode(shopId: string, code: string) {
  return (
    recall<OfflineProduct[]>('catalog', shopId)?.find(
      (p) => p.barcode === code || p.shortBarcode === code,
    ) ?? null
  );
}
export function offlineSearch(shopId: string, query: string, category = '') {
  const words = query.toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
  return (recall<OfflineProduct[]>('catalog', shopId) ?? [])
    .filter((p) => {
      if (category && p.category !== category) return false;
      const text =
        `${p.name} ${p.barcode} ${p.shortBarcode ?? ''} ${p.sku ?? ''}`.toLocaleLowerCase(
          'ru',
        );
      return words.every((word) => text.includes(word));
    })
    .slice(0, 24);
}
