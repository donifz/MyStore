import { api, ApiError, errorText, setCsrf } from '../api/client';
import type { Me } from '../api/types';
import type { Unit } from '../api/units';
import { isNetworkError } from './snapshot';

/**
 * Sales made without a connection. Each keeps the idempotency key of its
 * original request, so sending it again can never sell the goods twice.
 */
export type QueuedSale = {
  key: string;
  path: string;
  body: any;
  totalMinor: number;
  createdAt: string;
  lines: { name: string; quantity: number; unit?: Unit }[];
  /** Set when the server refused the sale; it waits for a person. */
  error?: string;
};
export const UNSENT_SALES =
  'Сначала отправьте сохранённые продажи: после закрытия смены сервер их не примет.';
const MAX_SALES = 500;
const CHANGED = 'mystore:offline-sales';
const storageKey = (userId: string, shopId: string) =>
  `mystore:offline-sales:${userId}:${shopId}`;

export function queuedSales(userId: string, shopId: string): QueuedSale[] {
  const raw = localStorage.getItem(storageKey(userId, shopId));
  if (!raw) return [];
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) throw new Error('Очередь продаж повреждена.');
  return list;
}
async function update(
  userId: string,
  shopId: string,
  change: (sales: QueuedSale[]) => QueuedSale[],
) {
  const key = storageKey(userId, shopId);
  await navigator.locks.request(key, () => {
    const next = change(queuedSales(userId, shopId));
    if (next.length) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
  });
  window.dispatchEvent(new Event(CHANGED));
}
export const queueSale = (userId: string, shopId: string, sale: QueuedSale) =>
  update(userId, shopId, (sales) => {
    if (sales.some((s) => s.key === sale.key)) return sales;
    if (sales.length >= MAX_SALES)
      throw new Error(
        'Слишком много неотправленных продаж. Восстановите связь.',
      );
    return [...sales, sale];
  });
export const removeSale = (userId: string, shopId: string, key: string) =>
  update(userId, shopId, (sales) => sales.filter((s) => s.key !== key));

export function onQueueChange(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener('storage', listener);
  };
}

export type SyncResult = 'done' | 'offline' | 'login';
/** Sends waiting sales in order. Only one tab does it at a time. */
export async function sendQueuedSales(
  userId: string,
  shopId: string,
  retryRefused = false,
): Promise<SyncResult> {
  return navigator.locks.request(
    storageKey(userId, shopId) + ':send',
    async (): Promise<SyncResult> => {
      const waiting = queuedSales(userId, shopId).filter(
        (s) => retryRefused || !s.error,
      );
      if (!waiting.length) return 'done';
      try {
        const me = await api<Me>('/auth/me');
        // Another employee signed in here: their session must not send these.
        if (me.userId !== userId) return 'login';
        setCsrf(me.csrfToken);
        for (const sale of waiting) {
          try {
            await api(sale.path, {
              method: 'POST',
              key: sale.key,
              body: sale.body,
              signal: AbortSignal.timeout(20000),
            });
            await removeSale(userId, shopId, sale.key);
          } catch (error) {
            const refused =
              error instanceof ApiError &&
              [400, 403, 404, 409].includes(error.status);
            if (!refused) throw error;
            await update(userId, shopId, (sales) =>
              sales.map((s) =>
                s.key === sale.key ? { ...s, error: errorText(error) } : s,
              ),
            );
          }
        }
        return 'done';
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return 'login';
        if (isNetworkError(error) || error instanceof ApiError)
          return 'offline';
        throw error;
      }
    },
  );
}
