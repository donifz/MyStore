import { formatQuantity, formatUnitPrice } from '../api/units';
import { ChangeEvent, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorText } from '../api/client';
import { formatSom } from '../api/money';
import { useSession } from '../auth/SessionProvider';
import {
  BATCH_SIZE,
  Cell,
  CheckedRow,
  FIELDS,
  ImportRow,
  MAX_ROWS,
  Mapping,
  cellText,
  checkRows,
  detectColumns,
  readTable,
  templateCsv,
} from './import-products';

type Batch = { key: string; lines: number[]; rows: ImportRow[] };
type Result = {
  created: number;
  received: number;
  skipped: { row: number; reason: 'barcode' | 'name' }[];
};
type Progress = {
  batches: Batch[];
  done: number;
  created: number;
  received: number;
  skipped: { line: number; reason: 'barcode' | 'name' }[];
};
const SKIP_REASON = {
  barcode: 'штрихкод уже есть в магазине',
  name: 'товар с таким названием уже есть',
};

export default function ImportProductsPage() {
  const { shopId } = useParams();
  const allowed =
    useSession().user?.shops.find((s) => s.id === shopId)?.role !== 'cashier';
  const [fileName, setFileName] = useState('');
  const [table, setTable] = useState<Cell[][]>([]);
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<Mapping>({});
  const [progress, setProgress] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const mapped = mapping.name !== undefined && mapping.salePrice !== undefined;
  const checked = useMemo<CheckedRow[]>(
    () => (mapped ? checkRows(table, headerRow, mapping) : []),
    [table, headerRow, mapping, mapped],
  );
  const good = checked.filter((r) => r.row);
  const bad = checked.filter((r) => r.error);
  const finished = progress && progress.done === progress.batches.length;

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setProgress(null);
    setTable([]);
    setFileName(file.name);
    try {
      const rows = await readTable(file);
      if (rows.length > MAX_ROWS + 20)
        throw new Error(`В одном файле может быть до ${MAX_ROWS} товаров.`);
      const found = detectColumns(rows);
      setTable(rows);
      setHeaderRow(found.headerRow);
      setMapping(found.mapping);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function run() {
    setBusy(true);
    setError('');
    let state: Progress;
    if (progress) state = progress;
    else {
      const batches: Batch[] = [];
      for (let i = 0; i < good.length; i += BATCH_SIZE) {
        const part = good.slice(i, i + BATCH_SIZE);
        batches.push({
          key: crypto.randomUUID(),
          lines: part.map((r) => r.line),
          rows: part.map((r) => r.row!),
        });
      }
      state = { batches, done: 0, created: 0, received: 0, skipped: [] };
    }
    setProgress(state);
    try {
      // Keys belong to batches, so continuing after an error adds nothing twice.
      for (const batch of state.batches.slice(state.done)) {
        const result = await api<Result>(`/shops/${shopId}/product-import`, {
          method: 'POST',
          key: batch.key,
          body: { rows: batch.rows },
        });
        state = {
          ...state,
          done: state.done + 1,
          created: state.created + result.created,
          received: state.received + result.received,
          skipped: [
            ...state.skipped,
            ...result.skipped.map((s) => ({
              line: batch.lines[s.row],
              reason: s.reason,
            })),
          ],
        };
        setProgress(state);
      }
    } catch (e) {
      setError(`${errorText(e)} Уже загруженные товары сохранены.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <Link className="back-link" to={`/seller/${shopId}/products`}>
        ← Товары
      </Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Каталог магазина</p>
          <h1>Импорт из Excel</h1>
          <p className="muted">
            Нужны столбцы «Название» и «Цена продажи». Если есть количество и
            закупочная цена, товар сразу поступит на склад.
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!allowed ? (
        <p>Импорт доступен владельцу и менеджеру.</p>
      ) : (
        <>
          <section className="panel page-stack">
            <label>
              Файл .xlsx или .csv
              <input
                type="file"
                accept=".xlsx,.csv"
                disabled={busy}
                onChange={(e) => void choose(e)}
              />
            </label>
            <a
              download="mystore-shablon.csv"
              href={
                'data:text/csv;charset=utf-8,' +
                encodeURIComponent(templateCsv())
              }
            >
              Скачать шаблон
            </a>
          </section>

          {table.length > 0 && !progress && (
            <section className="panel page-stack">
              <h2>Столбцы файла «{fileName}»</h2>
              <div className="import-columns">
                {FIELDS.map(({ field, label }) => (
                  <label key={field}>
                    {label}
                    <select
                      value={mapping[field] ?? ''}
                      onChange={(e) =>
                        setMapping((old) => ({
                          ...old,
                          [field]:
                            e.target.value === ''
                              ? undefined
                              : Number(e.target.value),
                        }))
                      }
                    >
                      <option value="">Нет в файле</option>
                      {table[headerRow].map((cell, index) => (
                        <option key={index} value={index}>
                          {cellText(cell) || `Столбец ${index + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {!mapped && (
                <p role="alert" className="error">
                  Укажите столбцы с названием и ценой продажи.
                </p>
              )}
            </section>
          )}

          {mapped && checked.length > 0 && !progress && (
            <section className="panel page-stack">
              <h2>
                Готово к загрузке: {good.length} из {checked.length}
              </h2>
              {bad.length > 0 && (
                <div role="status">
                  <p>Эти строки не загрузятся:</p>
                  <ul>
                    {bad.slice(0, 20).map((r) => (
                      <li key={r.line}>
                        Строка {r.line}: {r.error}
                      </li>
                    ))}
                  </ul>
                  {bad.length > 20 && <p>И ещё {bad.length - 20}.</p>}
                </div>
              )}
              {good.length > 0 && (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Название</th>
                        <th>Цена</th>
                        <th>Штрихкод</th>
                        <th>Количество</th>
                        <th>Категория</th>
                      </tr>
                    </thead>
                    <tbody>
                      {good.slice(0, 10).map(({ line, row }) => (
                        <tr key={line}>
                          <td>{row!.name}</td>
                          <td>
                            {formatUnitPrice(row!.salePriceMinor, row!.unit)}
                          </td>
                          <td>{row!.barcode ?? 'создастся'}</td>
                          <td>
                            {formatQuantity(row!.quantity ?? 0, row!.unit)}
                          </td>
                          <td>
                            {[row!.category, row!.subcategory]
                              .filter(Boolean)
                              .join(' / ') || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <button
                type="button"
                className="primary"
                disabled={busy || good.length === 0}
                onClick={() => void run()}
              >
                Загрузить товары: {good.length}
              </button>
            </section>
          )}

          {progress && (
            <section className="panel page-stack">
              <h2>{finished ? 'Импорт завершён' : 'Загружаем товары'}</h2>
              <progress value={progress.done} max={progress.batches.length} />
              <p role="status">
                Добавлено: {progress.created}. На склад поступило:{' '}
                {progress.received}. Пропущено: {progress.skipped.length}.
              </p>
              {progress.skipped.length > 0 && (
                <ul>
                  {progress.skipped.slice(0, 20).map((s) => (
                    <li key={s.line}>
                      Строка {s.line}: {SKIP_REASON[s.reason]}
                    </li>
                  ))}
                </ul>
              )}
              {!finished && !busy && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => void run()}
                >
                  Продолжить
                </button>
              )}
              {finished && (
                <Link className="button" to={`/seller/${shopId}/products`}>
                  К товарам
                </Link>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
