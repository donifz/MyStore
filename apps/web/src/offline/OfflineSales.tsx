import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { formatDate, formatSom } from '../api/money';
import { formatQuantity, isMeasured } from '../api/units';
import { notifyShiftChanged } from '../pos/use-current-shift';
import {
  onQueueChange,
  QueuedSale,
  queuedSales,
  removeSale,
  sendQueuedSales,
  SyncResult,
} from './sales-queue';
import { OfflineProduct, remember } from './snapshot';

export function useQueuedSales(userId: string, shopId: string) {
  const read = useCallback(() => {
    try {
      return queuedSales(userId, shopId);
    } catch {
      return [];
    }
  }, [userId, shopId]);
  const [sales, setSales] = useState<QueuedSale[]>(read);
  useEffect(() => {
    setSales(read());
    return onQueueChange(() => setSales(read()));
  }, [read]);
  return sales;
}

/** Keeps the catalogue for offline work, sends waiting sales and shows them. */
export default function OfflineSales({
  userId,
  shopId,
}: {
  userId: string;
  shopId: string;
}) {
  const sales = useQueuedSales(userId, shopId);
  const [state, setState] = useState<SyncResult>('done');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!navigator.onLine) return;
      api<OfflineProduct[]>(`/shops/${shopId}/pos/offline-catalog`)
        .then((items) => {
          if (active && Array.isArray(items))
            remember('catalog', shopId, items);
        })
        .catch(() => {
          /* The previous copy stays. */
        });
    };
    load();
    const timer = window.setInterval(load, 10 * 60_000);
    window.addEventListener('online', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('online', load);
    };
  }, [shopId]);

  const send = useCallback(
    async (retryRefused = false) => {
      setBusy(true);
      try {
        const before = queuedSales(userId, shopId).length;
        setState(await sendQueuedSales(userId, shopId, retryRefused));
        if (queuedSales(userId, shopId).length !== before) notifyShiftChanged();
      } catch {
        setState('offline');
      } finally {
        setBusy(false);
      }
    },
    [userId, shopId],
  );
  const waiting = sales.filter((s) => !s.error).length;
  useEffect(() => {
    if (!waiting) return;
    const attempt = () => {
      if (navigator.onLine) void send();
    };
    attempt();
    const timer = window.setInterval(attempt, 20_000);
    window.addEventListener('online', attempt);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', attempt);
    };
  }, [waiting > 0, send]);

  if (!sales.length) return null;
  const total = sales.reduce((sum, s) => sum + s.totalMinor, 0);
  const refused = sales.filter((s) => s.error);
  function discard(sale: QueuedSale) {
    if (
      window.confirm(
        `Удалить продажу на ${formatSom(sale.totalMinor)} с этого устройства? Она не попадёт в учёт.`,
      )
    )
      void removeSale(userId, shopId, sale.key);
  }
  return (
    <section
      className={
        refused.length ? 'error offline-sales' : 'notice offline-sales'
      }
      role="status"
      aria-label="Неотправленные продажи"
    >
      <strong>
        Не отправлено продаж: {sales.length} на {formatSom(total)}
      </strong>
      <p>
        {state === 'login'
          ? 'Войдите под тем же сотрудником, чтобы отправить продажи.'
          : waiting
            ? 'Они сохранены на этом устройстве и уйдут сами, когда появится связь. Не очищайте данные браузера.'
            : 'Сервер не принял эти продажи. Исправьте причину и повторите.'}
      </p>
      {refused.length > 0 && (
        <ul>
          {refused.map((sale) => (
            <li key={sale.key}>
              {formatDate(sale.createdAt)} · {formatSom(sale.totalMinor)} ·{' '}
              {sale.lines
                .map(
                  (l) =>
                    `${l.name} × ${isMeasured(l.unit) ? formatQuantity(l.quantity, l.unit) : l.quantity}`,
                )
                .join(', ')}
              . {sale.error}{' '}
              <button
                type="button"
                className="pos-link-button"
                disabled={busy}
                onClick={() => discard(sale)}
              >
                Удалить
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" disabled={busy} onClick={() => void send(true)}>
        {busy ? 'Отправляем…' : 'Отправить сейчас'}
      </button>
    </section>
  );
}
