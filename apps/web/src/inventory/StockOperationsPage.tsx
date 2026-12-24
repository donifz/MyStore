import {
  formatQuantity,
  isMeasured,
  parseQuantity,
  parseUnitPrice,
  quantityText,
  type Unit,
  unitLabel,
} from '../api/units';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, errorText } from '../api/client';
import { useSession } from '../auth/SessionProvider';
import { parseSom } from '../api/money';
type Variant = { id: string; name: string; barcode: string; unit?: Unit };
type Balance = {
  physical: number;
  reserved: number;
  available: number;
  stockValueMinor: number;
};
type Defects = { quantity: number; valueMinor: number };
export default function StockOperationsPage() {
  const { shopId } = useParams(),
    session = useSession();
  const role = session.user?.shops.find((s) => s.id === shopId)?.role;
  const [items, setItems] = useState<Variant[]>([]),
    [variantId, setVariantId] = useState('');
  const [code, setCode] = useState(''),
    [balance, setBalance] = useState<Balance | null>(null),
    [defects, setDefects] = useState<Defects | null>(null);
  const [count, setCount] = useState(''),
    [quantity, setQuantity] = useState(''),
    [unitCost, setUnitCost] = useState('0');
  const [reason, setReason] = useState(''),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false);
  const unit = items.find((v) => v.id === variantId)?.unit;
  // Keep the same key after a network failure; changing the form starts a new operation.
  const [key, setKey] = useState(() => crypto.randomUUID());
  useEffect(() => {
    if (!shopId || role === 'cashier') return;
    void api<{ items: Variant[] }>(`/shops/${shopId}/variants?pageSize=100`)
      .then((r) => setItems(r.items))
      .catch((e) => setError(errorText(e)));
  }, [shopId, role]);
  useEffect(() => {
    if (!variantId || !shopId) return;
    void Promise.all([
      api<Balance>(`/shops/${shopId}/stock/${variantId}`),
      api<Defects>(`/shops/${shopId}/inventory/defects/${variantId}`),
    ])
      .then(([stock, broken]) => {
        setBalance(stock);
        setDefects(broken);
        setCount(quantityText(stock.physical, unit));
      })
      .catch((e) => setError(errorText(e)));
  }, [shopId, variantId, unit]);
  async function scan(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const found = await api<Variant>(
        `/shops/${shopId}/variants/by-barcode?code=${encodeURIComponent(code.trim())}`,
      );
      // The list holds the first hundred products; a scanned one may be beyond.
      setItems((list) =>
        list.some((v) => v.id === found.id) ? list : [found, ...list],
      );
      setVariantId(found.id);
      setKey(crypto.randomUUID());
      setCode('');
    } catch (e) {
      setError(errorText(e));
    }
  }
  async function post(kind: 'counts' | 'writeoffs' | 'defects/disposals') {
    if (!variantId || !balance) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const body =
        kind === 'counts'
          ? {
              variantId,
              expectedQuantity: balance.physical,
              countedQuantity: parseQuantity(count, unit),
              unitCostMinor: parseUnitPrice(unitCost, unit),
              reason,
            }
          : { variantId, quantity: parseQuantity(quantity, unit), reason };
      const result = await api<{ id: string }>(
        `/shops/${shopId}/inventory/${kind}`,
        { method: 'POST', key, body },
      );
      setSuccess(`Документ проведён: ${result.id}`);
      setKey(crypto.randomUUID());
      const [stock, broken] = await Promise.all([
        api<Balance>(`/shops/${shopId}/stock/${variantId}`),
        api<Defects>(`/shops/${shopId}/inventory/defects/${variantId}`),
      ]);
      setBalance(stock);
      setDefects(broken);
      setCount(quantityText(stock.physical, unit));
      setReason('');
      setQuantity('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (role === 'cashier' || !role)
    return <p role="alert">Нет доступа к складским операциям.</p>;
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Складской учёт</p>
          <h1>Инвентаризация и списание</h1>
          <p className="muted">
            Пересчёт фактических остатков, списание годного запаса и утилизация
            возвращённого брака
          </p>
        </div>
      </div>
      <section className="panel form-panel" style={{ marginTop: 0 }}>
        <div className="form-grid" style={{ marginBottom: '1.25rem' }}>
          <form
            onSubmit={scan}
            style={{ display: 'flex', gap: '10px', alignItems: 'flex-end' }}
          >
            <label style={{ flex: 1, margin: 0 }}>
              Сканировать штрихкод
              <input
                value={code}
                placeholder="Введите или отсканируйте штрихкод"
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button className="secondary">Найти</button>
          </form>
          <label style={{ margin: 0 }}>
            Товар
            <select
              value={variantId}
              onChange={(e) => {
                setVariantId(e.target.value);
                setKey(crypto.randomUUID());
              }}
            >
              <option value="">Выберите товар</option>
              {items.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {v.barcode}
                </option>
              ))}
            </select>
          </label>
        </div>
        {balance && (
          <div className="form-grid">
            <div className="notice form-grid-full">
              <p style={{ margin: '0 0 0.25rem' }}>
                В наличии: {formatQuantity(balance.physical, unit)}; резерв:{' '}
                {formatQuantity(balance.reserved, unit)}; доступно:{' '}
                {formatQuantity(balance.available, unit)}.
              </p>
              <p style={{ margin: 0 }}>
                Возвращённый брак отдельно:{' '}
                {formatQuantity(defects?.quantity ?? 0, unit)}.
              </p>
            </div>
            <label>
              Фактически посчитано
              <input
                type={isMeasured(unit) ? 'text' : 'number'}
                inputMode="decimal"
                min={0}
                max={1000000000}
                value={count}
                onChange={(e) => {
                  const val = e.target.value
                    .replace(isMeasured(unit) ? /[^\d.,]/g : /\D/g, '')
                    .replace(/^0+(?=\d)/, '');
                  if (e.target.value !== val) e.currentTarget.value = val;
                  setCount(val);
                  setKey(crypto.randomUUID());
                }}
              />
            </label>
            <label>
              Стоимость добавленной единицы, сом
              {isMeasured(unit) ? ` за ${unitLabel(unit)}` : ''}
              <input
                inputMode="decimal"
                value={unitCost}
                onChange={(e) => {
                  setUnitCost(e.target.value);
                  setKey(crypto.randomUUID());
                }}
              />
            </label>
            <label>
              Количество к списанию или утилизации
              <input
                type={isMeasured(unit) ? 'text' : 'number'}
                inputMode="decimal"
                min={1}
                max={1000000000}
                value={quantity}
                onChange={(e) => {
                  const val = e.target.value
                    .replace(isMeasured(unit) ? /[^\d.,]/g : /\D/g, '')
                    .replace(/^0+(?=\d)/, '');
                  if (e.target.value !== val) e.currentTarget.value = val;
                  setQuantity(val);
                  setKey(crypto.randomUUID());
                }}
              />
            </label>
            <label>
              Причина
              <input
                maxLength={500}
                value={reason}
                placeholder="Обязательно укажите основание операции"
                onChange={(e) => {
                  setReason(e.target.value);
                  setKey(crypto.randomUUID());
                }}
              />
            </label>
            <div className="actions form-grid-full">
              <button
                className="primary"
                disabled={busy || !reason.trim()}
                onClick={() => void post('counts')}
              >
                Провести пересчёт
              </button>
              <button
                className="secondary"
                disabled={busy || !reason.trim() || !quantity}
                onClick={() => void post('writeoffs')}
              >
                Списать годный запас
              </button>
              <button
                className="danger"
                disabled={busy || !reason.trim() || !quantity}
                onClick={() => void post('defects/disposals')}
              >
                Утилизировать брак
              </button>
            </div>
          </div>
        )}
        {success && (
          <p role="status" className="success" style={{ marginTop: '1rem' }}>
            {success}
          </p>
        )}
        {error && (
          <p role="alert" className="error" style={{ marginTop: '1rem' }}>
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
