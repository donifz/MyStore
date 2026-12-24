import { formatQuantity, formatUnitPrice, isMeasured } from '../api/units';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useSession } from '../auth/SessionProvider';
import { parseSom, formatSom } from '../api/money';
import { api, errorText } from '../api/client';
import { useShopLiveSync } from '../api/use-shop-live-sync';
import { useEffect, useRef, useState } from 'react';
import { useDocument } from '../drafts/use-document';
import DocumentEditor from '../drafts/DocumentEditor';
import { useCurrentShift } from '../pos/use-current-shift';
import ReceivingConfirmationSheet from './ReceivingConfirmationSheet';
import { validateReceivingDraft } from './receiving-validation';
import ProductThumb from '../catalog/ProductThumb';
import BarcodeLabel from '../catalog/BarcodeLabel';

/** «2026-12-03» or «2026-12-03T00:00:00.000Z» → «03.12.2026». */
function receiptDay(value?: string | null) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : (value ?? '—');
}

function declinedPositions(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return 'позиций';
  if (mod10 === 1) return 'позиция';
  if (mod10 >= 2 && mod10 <= 4) return 'позиции';
  return 'позиций';
}

function declinedUnits(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return 'единиц';
  if (mod10 === 1) return 'единица';
  if (mod10 >= 2 && mod10 <= 4) return 'единицы';
  return 'единиц';
}

function ReceivingWorkspace({
  shopId,
  userId,
}: {
  shopId: string;
  userId: string;
}) {
  const doc = useDocument({ userId, shopId, kind: 'receiving' });
  const shift = useCurrentShift(shopId);
  const activeShift =
    shift.current && 'id' in shift.current ? shift.current : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const createAtEntry = searchParams.get('create') === '1';
  const parentId = searchParams.get('parentId') || undefined;
  // The till sends an unknown scanned code here to create its card.
  const [entryBarcode] = useState(() => {
    const code = (searchParams.get('barcode') ?? '').trim();
    return code && code.length <= 64 && !/\s/.test(code) ? code : '';
  });
  const [returnToPos] = useState(() => searchParams.get('from') === 'pos');
  useEffect(() => {
    if (createAtEntry) {
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      next.delete('barcode');
      next.delete('from');
      setSearchParams(next, { replace: true });
      void doc.beginProductCreation(entryBarcode);
    }
  }, [createAtEntry]);
  const [documentNumber, setDocumentNumber] = useState(
      doc.draft.submission?.body?.documentNumber ?? '',
    ),
    [supplier, setSupplier] = useState(
      doc.draft.submission?.body?.supplier ?? '',
    ),
    [receivedOn, setReceivedOn] = useState(
      doc.draft.submission?.body?.receivedOn ??
        new Date().toISOString().slice(0, 10),
    ),
    [comment, setComment] = useState(doc.draft.submission?.body?.comment ?? ''),
    [confirmOpen, setConfirmOpen] = useState(false),
    [history, setHistory] = useState<any[]>([]),
    [historyTick, setHistoryTick] = useState(0),
    [selectedReceipt, setSelectedReceipt] = useState<any | null>(null),
    [printLine, setPrintLine] = useState<any | null>(null),
    [detailError, setDetailError] = useState('');
  useEffect(() => {
    void api<any[]>(`/shops/${shopId}/receivings`)
      .then((items) => setHistory(Array.isArray(items) ? items : []))
      .catch(() => undefined);
  }, [shopId, doc.success, historyTick]);
  useShopLiveSync(
    shopId,
    ['receiving.updated', 'inventory.updated', 'catalog.updated'],
    () => setHistoryTick((tick) => tick + 1),
  );
  async function openDetail(id: string) {
    setDetailError('');
    try {
      const detail = await api<any>(`/shops/${shopId}/receivings/${id}`);
      setSelectedReceipt(detail);
    } catch (e) {
      setDetailError(errorText(e));
    }
  }
  useEffect(() => {
    if (doc.success && doc.success.includes('Документ проведён')) {
      setDocumentNumber('');
      setSupplier('');
      setComment('');
      setConfirmOpen(false);
    }
  }, [doc.success]);
  let sum = 0n;
  for (const l of doc.draft.lines) {
    try {
      sum += BigInt(parseSom(l.unitCostText ?? '')) * BigInt(l.quantity);
    } catch {}
  }
  const totalUnits = doc.draft.lines.reduce(
    (n, l) => n + (isMeasured(l.unit) ? 1 : l.quantity),
    0,
  );
  const metaDisabled = doc.busy || !!doc.draft.submission;
  async function submit() {
    try {
      const body = doc.draft.submission?.body ?? {
        ...(documentNumber.trim()
          ? { documentNumber: documentNumber.trim() }
          : {}),
        supplier: supplier.trim(),
        receivedOn,
        comment: comment.trim(),
        lines: validateReceivingDraft(doc.draft.lines),
      };
      const total = (
        body.lines as { quantity: number; unitCostMinor: number }[]
      ).reduce((n, l) => n + BigInt(l.quantity) * BigInt(l.unitCostMinor), 0n);
      if (total > BigInt(Number.MAX_SAFE_INTEGER))
        throw new Error('Сумма слишком велика.');
      await doc.send(
        `/shops/${shopId}/receivings`,
        body,
        doc.draft.primaryReceiving?.receivingKey,
      );
      setConfirmOpen(false);
    } catch (e) {
      doc.setError(errorText(e));
    }
  }
  return (
    <div className="receiving-page">
      <div className="page-heading receiving-page-header">
        <div className="receiving-header-main">
          <div className="receiving-title-row">
            <Link
              to={`/seller/${shopId}`}
              className="receiving-back-link"
              aria-label="Назад к магазину"
            >
              ‹
            </Link>
            <h1>Приёмка</h1>
            <span className="receiving-subtitle">Поступление товара</span>
          </div>
          {returnToPos && (
            <Link
              to={`/seller/${shopId}/pos`}
              state={entryBarcode ? { scanCode: entryBarcode } : undefined}
              className="button secondary receiving-return-pos"
            >
              ‹ Вернуться в кассу
              {entryBarcode ? ' и добавить товар в чек' : ''}
            </Link>
          )}
          <p className="muted receiving-header-desc">
            Сканируйте товар, укажите количество и закупочную цену
          </p>
        </div>
        <div className="receiving-header-meta">
          <span
            className={`receiving-shift-pill ${activeShift ? 'open' : 'closed'}`}
          >
            <span className="pos-dot" aria-hidden="true" />
            <span>{activeShift ? 'Смена открыта' : 'Смена не открыта'}</span>
          </span>
          <button
            type="button"
            className="button primary receiving-create-btn"
            disabled={
              doc.busy ||
              doc.blocked ||
              !doc.online ||
              !!doc.draft.submission ||
              !!doc.productCreation
            }
            onClick={() => void doc.beginProductCreation('')}
          >
            <span aria-hidden="true">+</span> Создать товар
          </button>
        </div>
      </div>

      <button
        type="button"
        className="receiving-doc-chip"
        onClick={() => setConfirmOpen(true)}
        aria-label="Реквизиты накладной"
      >
        <span className="receiving-doc-chip-left">
          <span className="receiving-doc-chip-icon" aria-hidden="true">
            📄
          </span>
          <span className="receiving-doc-chip-text">
            {documentNumber.trim()
              ? `Накладная № ${documentNumber}`
              : 'Накладная (черновик)'}
            {supplier.trim() ? ` · ${supplier}` : ''}
          </span>
        </span>
        <span className="receiving-doc-chip-arrow" aria-hidden="true">
          ›
        </span>
      </button>

      <div className="pos-grid receiving-workspace-grid">
        <DocumentEditor
          doc={doc}
          receiving
          shopId={shopId}
          parentId={parentId}
          receivingMetadata={{
            ...(documentNumber.trim()
              ? { documentNumber: documentNumber.trim() }
              : {}),
            supplier: supplier.trim(),
            receivedOn,
            comment: comment.trim(),
          }}
        />
        <aside className="panel summary-panel receiving-summary-panel">
          <h2>Итого к приёмке</h2>
          <div className="receiving-kpi-grid">
            <div className="receiving-kpi-tile">
              <span>Позиций</span>
              <strong>{doc.draft.lines.length}</strong>
            </div>
            <div className="receiving-kpi-tile">
              <span>Всего единиц</span>
              <strong>{totalUnits}</strong>
            </div>
            <div className="receiving-kpi-tile receiving-kpi-total">
              <span>Сумма к приёмке</span>
              <p className="total">
                {sum <= BigInt(Number.MAX_SAFE_INTEGER)
                  ? formatSom(Number(sum))
                  : 'Сумма превышена'}
              </p>
            </div>
          </div>
          <div className="receiving-info-box">
            <span className="receiving-info-icon" aria-hidden="true">
              i
            </span>
            <p className="muted">
              После проведения товар появится в остатках. Карточка сама не
              создаёт приход.
            </p>
          </div>
          <button
            className="primary full-width receiving-submit-btn"
            disabled={
              !doc.online ||
              doc.busy ||
              doc.blocked ||
              !!doc.productCreation ||
              !doc.draft.lines.length
            }
            onClick={() => void submit()}
          >
            <svg
              className="receiving-btn-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>
              {doc.busy
                ? 'Проведение…'
                : doc.draft.submission
                  ? 'Повторить исходный запрос'
                  : 'Провести приёмку'}
            </span>
          </button>
          <button
            type="button"
            className="secondary full-width receiving-print-btn"
            onClick={() => window.print()}
            disabled={!doc.draft.lines.length}
          >
            <svg
              className="receiving-btn-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9V4h12v5M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="6" />
            </svg>
            <span>Печать документа</span>
          </button>
          <details className="receiving-metadata">
            <summary>Дополнительные данные документа</summary>
            <div className="receiving-metadata-fields">
              <label>
                Поставщик
                <div className="receiving-supplier-box">
                  <input
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    disabled={metaDisabled}
                    placeholder="Например, ОсОО «ФудТрейд»"
                  />
                  {supplier && !metaDisabled && (
                    <button
                      type="button"
                      className="receiving-supplier-clear"
                      aria-label="Очистить поставщика"
                      onClick={() => setSupplier('')}
                    >
                      ×
                    </button>
                  )}
                </div>
              </label>
              <div className="receiving-meta-row">
                <label>
                  Номер документа
                  <input
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    disabled={metaDisabled}
                    placeholder="ПН-000123"
                  />
                </label>
                <label>
                  Дата поставки
                  <input
                    type="date"
                    value={receivedOn}
                    onChange={(e) => setReceivedOn(e.target.value)}
                    disabled={metaDisabled}
                  />
                </label>
              </div>
              <label>
                Комментарий
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={metaDisabled}
                  placeholder="Например, накладная №123"
                />
              </label>
            </div>
          </details>
        </aside>
      </div>

      {/* MOBILE STICKY BOTTOM BAR */}
      <div className="receiving-mobile-bar">
        <div className="receiving-mobile-kpi-card">
          <div className="receiving-mobile-kpi-info">
            <span className="receiving-mobile-kpi-icon" aria-hidden="true">
              📦
            </span>
            <div className="receiving-mobile-kpi-copy">
              <span className="receiving-mobile-kpi-label">
                Итого к приёмке
              </span>
              <strong className="receiving-mobile-kpi-meta">
                {doc.draft.lines.length}{' '}
                {declinedPositions(doc.draft.lines.length)} · {totalUnits}{' '}
                {declinedUnits(totalUnits)}
              </strong>
            </div>
          </div>
          <div className="receiving-mobile-kpi-sum">
            <span className="receiving-mobile-sum-label">Сумма закупки</span>
            <strong className="receiving-mobile-sum-amount">
              {sum <= BigInt(Number.MAX_SAFE_INTEGER)
                ? formatSom(Number(sum))
                : 'Сумма превышена'}
            </strong>
          </div>
        </div>
        <button
          type="button"
          className="button primary receiving-mobile-submit-btn"
          disabled={
            !doc.online ||
            doc.busy ||
            doc.blocked ||
            !!doc.productCreation ||
            !doc.draft.lines.length
          }
          onClick={() => void submit()}
        >
          <svg
            className="receiving-btn-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          <span>
            {doc.busy
              ? 'Проведение…'
              : doc.draft.submission
                ? 'Повторить исходный запрос'
                : 'Провести приёмку'}
          </span>
        </button>
      </div>

      {/* CONFIRMATION BOTTOM SHEET MODAL */}
      <ReceivingConfirmationSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        supplier={supplier}
        setSupplier={setSupplier}
        documentNumber={documentNumber}
        setDocumentNumber={setDocumentNumber}
        receivedOn={receivedOn}
        setReceivedOn={setReceivedOn}
        comment={comment}
        setComment={setComment}
        lineCount={doc.draft.lines.length}
        totalUnits={totalUnits}
        totalSum={sum}
        onSubmit={submit}
        isSubmitting={doc.busy}
        isSubmissionPending={!!doc.draft.submission}
        error={doc.error}
        disabled={!doc.online || doc.blocked}
      />

      <details className="panel receiving-history" open>
        <summary>
          <h2>История приёмок</h2>
          <span className="muted">Последние 100 проведённых документов</span>
        </summary>
        {detailError && (
          <p role="alert" className="error">
            {detailError}
          </p>
        )}
        {selectedReceipt && (
          <div
            className="panel"
            style={{ marginBottom: '1rem' }}
            aria-label={`Детали приёмки ${selectedReceipt.documentNumber}`}
          >
            <div className="page-heading">
              <div>
                <h3>Накладная {selectedReceipt.documentNumber}</h3>
                <p className="muted">
                  Дата: {receiptDay(selectedReceipt.receivedOn)} · Поставщик:{' '}
                  {selectedReceipt.supplier || '—'} · Создал:{' '}
                  {selectedReceipt.createdBy}
                </p>
                {selectedReceipt.comment && (
                  <p className="muted">
                    Комментарий: {selectedReceipt.comment}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setSelectedReceipt(null)}>
                Закрыть детали
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Товар</th>
                    <th>Количество</th>
                    <th>Закупочная цена</th>
                    <th>Цена продажи</th>
                    <th>Сумма</th>
                    <th className="no-print">Действие</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedReceipt.lines?.map((line: any) => (
                    <tr key={line.variantId}>
                      <td>
                        <div className="catalog-product-cell">
                          <ProductThumb
                            photoUrl={line.photoUrl}
                            name={line.name}
                          />
                          <div className="catalog-product-info">
                            <strong>{line.name}</strong>
                            <small className="code">{line.barcode}</small>
                          </div>
                        </div>
                      </td>
                      <td>{formatQuantity(line.quantity, line.unit)}</td>
                      <td>
                        {formatUnitPrice(Number(line.unitCostMinor), line.unit)}
                      </td>
                      <td>
                        {line.salePriceMinor != null
                          ? formatUnitPrice(
                              Number(line.salePriceMinor),
                              line.unit,
                            )
                          : '—'}
                      </td>
                      <td>{formatSom(Number(line.valueMinor))}</td>
                      <td className="no-print">
                        <button
                          type="button"
                          onClick={() => setPrintLine(line)}
                        >
                          Печать
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {printLine && (
          <div
            className="barcode-dialog-backdrop"
            role="presentation"
            onClick={() => setPrintLine(null)}
          >
            <section
              className="barcode-dialog panel"
              role="dialog"
              aria-modal="true"
              aria-label={`Этикетка: ${printLine.name}`}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="barcode-dialog-heading">
                <h2>Печать этикетки</h2>
                <button
                  type="button"
                  aria-label="Закрыть"
                  onClick={() => setPrintLine(null)}
                >
                  ×
                </button>
              </div>
              <BarcodeLabel
                product={{
                  id: printLine.variantId,
                  name: printLine.name,
                  barcode: printLine.barcode,
                  shortBarcode: printLine.shortBarcode,
                  sku: printLine.sku,
                  salePriceMinor: Number(printLine.salePriceMinor ?? 0),
                }}
                copies={Number(printLine.quantity) || 1}
                onPrint={(copies) => {
                  void api(`/shops/${shopId}/variants/label-prints`, {
                    method: 'POST',
                    body: {
                      items: [{ variantId: printLine.variantId, copies }],
                    },
                  }).catch(() => undefined);
                }}
              />
            </section>
          </div>
        )}
        {!history.length ? (
          <p className="muted">Приёмок пока нет.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Номер</th>
                  <th>Дата</th>
                  <th>Поставщик</th>
                  <th>Сумма</th>
                  <th>Создал</th>
                  <th className="no-print">Состав</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td>{item.documentNumber}</td>
                    <td>{receiptDay(item.receivedOn)}</td>
                    <td>{item.supplier || '—'}</td>
                    <td>{formatSom(Number(item.totalMinor))}</td>
                    <td>{item.createdBy}</td>
                    <td className="no-print">
                      <button
                        type="button"
                        onClick={() => void openDetail(item.id)}
                      >
                        Состав
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </div>
  );
}
export default function ReceivingPage() {
  const { shopId } = useParams(),
    s = useSession();
  if (s.user?.shops.find((x) => x.id === shopId)?.role === 'cashier')
    return <p role="alert">Недостаточно прав для приёмки.</p>;
  return (
    <ReceivingWorkspace
      key={shopId + s.user!.userId}
      shopId={shopId!}
      userId={s.user!.userId}
    />
  );
}
