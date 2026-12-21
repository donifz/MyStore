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
// One record per sale. Tabs may see each other's localStorage writes late, even
// under a Web Lock, so a shared list could silently lose a sale.
const prefixOf = (userId: string, shopId: string) =>
  `mystore:offline-sales:${userId}:${shopId}:`;

export function queuedSales(userId: string, shopId: string): QueuedSale[] {
  const prefix = prefixOf(userId, shopId);
  return Object.keys(localStorage)
    .filter((name) => name.startsWith(prefix))
    .flatMap((name) => {
      const raw = localStorage.getItem(name);
      return raw ? [JSON.parse(raw) as QueuedSale] : [];
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
function store(userId: string, shopId: string, sale: QueuedSale) {
  localStorage.setItem(
    prefixOf(userId, shopId) + sale.key,
    JSON.stringify(sale),
  );
  window.dispatchEvent(new Event(CHANGED));
}
export function queueSale(userId: string, shopId: string, sale: QueuedSale) {
  if (queuedSales(userId, shopId).length >= MAX_SALES)
    throw new Error('Слишком много неотправленных продаж. Восстановите связь.');
  store(userId, shopId, sale);
}
export function removeSale(userId: string, shopId: string, key: string) {
  localStorage.removeItem(prefixOf(userId, shopId) + key);
  window.dispatchEvent(new Event(CHANGED));
}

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
    prefixOf(userId, shopId) + 'send',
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
            removeSale(userId, shopId, sale.key);
          } catch (error) {
            const refused =
              error instanceof ApiError &&
              [400, 403, 404, 409].includes(error.status);
            if (!refused) throw error;
            store(userId, shopId, { ...sale, error: errorText(error) });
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
