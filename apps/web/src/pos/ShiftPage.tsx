import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSession } from '../auth/SessionProvider';
import { parseSom, formatSom, formatDate } from '../api/money';
import { api, errorText } from '../api/client';
import { useDocument } from '../drafts/use-document';
import { notifyShiftChanged, useCurrentShift } from './use-current-shift';
import { useRegisters } from './use-registers';
import RegistersPanel from './RegistersPanel';
import { useQueuedSales } from '../offline/OfflineSales';
import { UNSENT_SALES } from '../offline/sales-queue';
import { CashTransaction, Shift } from '../api/types';

type DetailedExpense = {
  reason: string;
  amount: string;
};

const DEFAULT_TEMPLATES = ['Обед', 'Упаковка / пакеты', 'Доставка'];

function getStoredTemplates(shopId: string): string[] {
  try {
    const raw = localStorage.getItem(`mystore:expense-templates:${shopId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_TEMPLATES;
}

function storeTemplates(shopId: string, reasons: string[]) {
  try {
    const unique = Array.from(
      new Set(reasons.map((r) => r.trim()).filter((r) => r.length > 0)),
    );
    if (unique.length > 0) {
      localStorage.setItem(
        `mystore:expense-templates:${shopId}`,
        JSON.stringify(unique),
      );
    }
  } catch {}
}

function shiftTime(iso: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Bishkek',
  }).format(new Date(iso));
}

function shiftDuration(iso: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 60000),
  );
  const h = Math.floor(minutes / 60);
  return h ? `${h} ч ${minutes % 60} мин` : `${minutes} мин`;
}

function ShiftWorkspace({
  shopId,
  userId,
}: {
  shopId: string;
  userId: string;
}) {
  const opening = useDocument({ shopId, userId, kind: 'shift-open' }),
    closing = useDocument({ shopId, userId, kind: 'shift-close' }),
    [openingCash, setOpeningCash] = useState('0'),
    [actual, setActual] = useState(''),
    [comment, setComment] = useState(''),
    [lastClosed, setLastClosed] = useState<Shift | null>(null),
    [latestShift, setLatestShift] = useState<Shift | null>(null),
    [shiftTrigger, setShiftTrigger] = useState(0),
    [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const suggestedCash = useRef('0');
  const [loadingTx, setLoadingTx] = useState(false);
  const [cashModal, setCashModal] = useState<'in' | 'out' | null>(null);
  const [cashAmount, setCashAmount] = useState('');
  const [cashReason, setCashReason] = useState('');
  const [cashBusy, setCashBusy] = useState(false);
  const [cashError, setCashError] = useState('');

  // Detailed expenses for closing
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseItems, setExpenseItems] = useState<DetailedExpense[]>(() => {
    return getStoredTemplates(shopId).map((reason) => ({
      reason,
      amount: '',
    }));
  });

  const unsent = useQueuedSales(userId, shopId);
  const isOwner =
    useSession().user?.shops.find((x) => x.id === shopId)?.role === 'owner';
  const s = useCurrentShift(
    shopId,
    `${opening.success}:${closing.success}:${shiftTrigger}`,
    isOwner,
  );
  const trigger = `${opening.success}:${closing.success}:${shiftTrigger}`;
  const { registers, setRegisters } = useRegisters(shopId, trigger);
  const freeRegisters = registers.filter((r) => r.active && !r.shift);
  const openShifts = registers.filter((r) => r.shift);
  const [registerId, setRegisterId] = useState('');
  const chosenRegister =
    freeRegisters.find((r) => r.id === registerId)?.id ??
    freeRegisters[0]?.id ??
    '';
  // The owner may look at any open shift or start one on a free register.
  const [view, setView] = useState('');
  const [viewed, setViewed] = useState<Shift | null>(null);
  const viewsShift = openShifts.some((r) => r.shift!.id === view);
  useEffect(() => {
    if (!viewsShift) {
      setViewed(null);
      return;
    }
    let active = true;
    api<Shift>(`/shops/${shopId}/pos/shifts/${view}`)
      .then((result) => {
        if (active) setViewed(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shopId, view, viewsShift, trigger]);
  const ownShift = openShifts.some((r) => r.shift!.actorId === userId);
  const shift =
    view === 'new' && !ownShift
      ? null
      : viewsShift && viewed?.id === view
        ? viewed
        : s.current && 'id' in s.current
          ? s.current
          : null;

  // Load latest shift (to display when current shift is closed)
  useEffect(() => {
    let active = true;
    api<Shift | null>(
      `/shops/${shopId}/pos/shifts/latest${chosenRegister ? `?registerId=${chosenRegister}` : ''}`,
    )
      .then((res) => {
        if (!active) return;
        setLatestShift(res);
        // Each drawer starts with what was left in it, unless edited by hand.
        const left =
          res && res.actualCashMinor !== null
            ? (res.actualCashMinor / 100).toFixed(0)
            : '0';
        const before = suggestedCash.current;
        suggestedCash.current = left;
        setOpeningCash((typed) => (!typed || typed === before ? left : typed));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shopId, shiftTrigger, opening.success, closing.success, chosenRegister]);

  const loadTransactions = useCallback(
    async (sId: string) => {
      setLoadingTx(true);
      try {
        const list = await api<CashTransaction[]>(
          `/shops/${shopId}/pos/shifts/${sId}/transactions`,
        );
        setTransactions(Array.isArray(list) ? list : []);
      } catch {
        // quiet
      } finally {
        setLoadingTx(false);
      }
    },
    [shopId],
  );

  useEffect(() => {
    if (shift?.id) {
      void loadTransactions(shift.id);
    } else {
      setTransactions([]);
    }
  }, [shift?.id, loadTransactions]);

  async function handleCashOperation(type: 'in' | 'out') {
    if (!shift) return;
    setCashError('');
    let minor: number;
    try {
      minor = parseSom(cashAmount);
      if (minor <= 0) {
        setCashError('Сумма должна быть больше нуля.');
        return;
      }
    } catch (e: any) {
      setCashError(e.message || 'Неверная сумма');
      return;
    }
    if (!cashReason.trim()) {
      setCashError('Укажите причину операции.');
      return;
    }
    setCashBusy(true);
    try {
      const endpoint = `/shops/${shopId}/pos/shifts/${shift.id}/cash-${type}`;
      await api(endpoint, {
        method: 'POST',
        key: crypto.randomUUID(),
        body: {
          amountMinor: minor,
          reason: cashReason.trim(),
        },
      });
      setCashModal(null);
      setCashAmount('');
      setCashReason('');
      setShiftTrigger((n) => n + 1);
      await loadTransactions(shift.id);
    } catch (e) {
      setCashError(errorText(e));
    } finally {
      setCashBusy(false);
    }
  }

  async function open() {
    try {
      const opened = await opening.send(
        `/shops/${shopId}/pos/shifts`,
        opening.draft.submission?.body ?? {
          openingCashMinor: parseSom(openingCash),
          ...(chosenRegister ? { registerId: chosenRegister } : {}),
        },
      );
      if (opened) {
        setView('');
        notifyShiftChanged();
      }
    } catch (e) {
      opening.setError(errorText(e));
    }
  }

  async function submitClose() {
    try {
      if (!shift && !closing.draft.submission) return;
      if (unsent.length) {
        closing.setError(UNSENT_SALES);
        return;
      }
      const validExpenses = expenseItems
        .filter((it) => it.reason.trim() && it.amount.trim())
        .map((it) => ({
          reason: it.reason.trim(),
          amountMinor: parseSom(it.amount),
        }))
        .filter((it) => it.amountMinor > 0);

      const body = closing.draft.submission?.body ?? {
        actualCashMinor: parseSom(actual),
        ...(comment.trim() ? { comment: comment.trim() } : {}),
        ...(validExpenses.length > 0 ? { expenses: validExpenses } : {}),
      };
      const result = await closing.send(
        closing.draft.submission?.path ??
          `/shops/${shopId}/pos/shifts/${shift!.id}/close`,
        body,
      );
      if (result) {
        notifyShiftChanged();
        setView('');
        setLastClosed(result as Shift);
        if (validExpenses.length > 0) {
          storeTemplates(
            shopId,
            validExpenses.map((e) => e.reason),
          );
        }
      }
    } catch (e) {
      closing.setError(errorText(e));
    }
  }

  // Active shift metrics calculation
  const activeMetrics = useMemo(() => {
    if (!shift) return null;
    const salesCash = shift.salesCashMinor || 0;
    const salesCard = shift.salesCardMinor || 0;
    const repCash = shift.repaymentsCashMinor || 0;
    const repCard = shift.repaymentsCardMinor || 0;
    const refCash = shift.refundsCashMinor || 0;
    const refCard = shift.refundsCardMinor || 0;

    const cashRevenue = salesCash + repCash - refCash;
    const cardRevenue = salesCard + repCard - refCard;
    const totalRevenue = cashRevenue + cardRevenue;

    const repaymentsTotal = repCash + repCard;
    const refundsTotal = refCash + refCard;

    return {
      totalRevenue,
      cashRevenue,
      cardRevenue,
      repaymentsTotal,
      refundsTotal,
    };
  }, [shift]);

  // Live discrepancy while typing actual cash
  const liveDiscrepancy = useMemo(() => {
    if (!shift || !actual.trim()) return null;
    try {
      const parsed = parseSom(actual);
      return parsed - shift.expectedCashMinor;
    } catch {
      return null;
    }
  }, [shift, actual]);

  // Total detailed expenses sum
  const totalDetailedExpensesMinor = useMemo(() => {
    return expenseItems.reduce((acc, it) => {
      if (!it.reason.trim() || !it.amount.trim()) return acc;
      try {
        const val = parseSom(it.amount);
        return acc + (val > 0 ? val : 0);
      } catch {
        return acc;
      }
    }, 0);
  }, [expenseItems]);

  const activeExpenseCount = useMemo(() => {
    return expenseItems.filter((it) => it.reason.trim() && it.amount.trim())
      .length;
  }, [expenseItems]);

  // Closed shift view data
  const closedShift =
    lastClosed || (latestShift?.status === 'closed' ? latestShift : null);

  const closedRevenue = useMemo(() => {
    if (!closedShift) return 0;
    const sales =
      (closedShift.salesCashMinor || 0) + (closedShift.salesCardMinor || 0);
    const rep =
      (closedShift.repaymentsCashMinor || 0) +
      (closedShift.repaymentsCardMinor || 0);
    const ref =
      (closedShift.refundsCashMinor || 0) + (closedShift.refundsCardMinor || 0);
    return Math.max(0, sales + rep - ref);
  }, [closedShift]);

  return (
    <>
      {!shift && (
        <div className="page-heading">
          <div>
            <p className="eyebrow">Контроль кассы</p>
            <h1 style={{ margin: 0 }}>Смена</h1>
          </div>
          <Link className="button" to={'/seller/' + shopId + '/pos'}>
            Перейти к кассе
          </Link>
        </div>
      )}

      {s.error && (
        <p role="alert" className="error">
          {s.error}
        </p>
      )}
      {s.loading && <p>Загрузка данных смены…</p>}
      {s.current && 'occupied' in s.current && (
        <p className="notice">
          Все кассы заняты. Дождитесь закрытия смены или попросите владельца
          добавить кассу.
        </p>
      )}

      {isOwner &&
        openShifts.length > 0 &&
        (openShifts.length > 1 || (!ownShift && freeRegisters.length > 0)) && (
          <div
            className="shift-switch"
            role="group"
            aria-label="Открытые смены"
          >
            {openShifts.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={shift?.id === r.shift!.id}
                onClick={() => setView(r.shift!.id)}
              >
                {r.name} · {r.shift!.email}
              </button>
            ))}
            {!ownShift && freeRegisters.length > 0 && (
              <button
                type="button"
                aria-pressed={!shift}
                onClick={() => setView('new')}
              >
                Открыть свою смену
              </button>
            )}
          </div>
        )}

      {opening.draft.submission && (
        <section className="panel form-panel">
          <h2>Подтвердить исходное открытие</h2>
          <p>
            Начальные наличные:{' '}
            {formatSom(opening.draft.submission.body.openingCashMinor)}
          </p>
          <button
            className="primary"
            disabled={opening.busy || opening.blocked || !opening.online}
            onClick={() => void open()}
          >
            Повторить открытие
          </button>
        </section>
      )}

      {closing.draft.submission && !shift && (
        <button
          className="primary"
          disabled={
            closing.busy ||
            closing.blocked ||
            !closing.online ||
            !!opening.draft.submission
          }
          onClick={() => void submitClose()}
        >
          Повторить закрытие
        </button>
      )}

      {lastClosed && (
        <section className="panel">
          <h2>Смена закрыта</h2>
          <p>Расхождение: {formatSom(lastClosed.discrepancyMinor ?? 0)}</p>
          <p>
            Фактические наличные: {formatSom(lastClosed.actualCashMinor ?? 0)}
          </p>
        </section>
      )}

      {shift ? (
        /* ================= OPEN SHIFT VIEW ================= */
        <div className="shift-open-layout shift-mock">
          <div className="shift-main">
            <header className="shift-head">
              <div>
                <div className="shift-title-row">
                  <h1 className="shift-title">Смена</h1>
                  <span className="shift-badge">
                    <span aria-hidden="true" />
                    Открыта
                  </span>
                </div>
                <p className="shift-sub">
                  {registers.length > 1 && shift.registerName
                    ? `${shift.registerName} · `
                    : ''}
                  С {formatDate(shift.openedAt)} ·{' '}
                  {shiftDuration(shift.openedAt)}
                </p>
              </div>
              <div className="shift-cash-actions">
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    setCashModal('in');
                    setCashError('');
                    setCashAmount('');
                    setCashReason('');
                  }}
                >
                  + Внесение
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    setCashModal('out');
                    setCashError('');
                    setCashAmount('');
                    setCashReason('');
                  }}
                >
                  − Изъятие
                </button>
              </div>
            </header>

            {cashModal && (
              <section className="shift-card shift-cash-form">
                <h3>
                  {cashModal === 'in'
                    ? 'Внесение наличных в кассу'
                    : 'Изъятие наличных из кассы'}
                </h3>
                {cashError && (
                  <p role="alert" className="error">
                    {cashError}
                  </p>
                )}
                <div className="shift-cash-fields">
                  <label>
                    Сумма, сом
                    <input
                      inputMode="decimal"
                      placeholder="0"
                      value={cashAmount}
                      onChange={(e) => setCashAmount(e.target.value)}
                      disabled={cashBusy}
                      autoFocus
                    />
                  </label>
                  <label>
                    Причина операции
                    <input
                      type="text"
                      maxLength={255}
                      placeholder={
                        cashModal === 'in'
                          ? 'Например: Разменный фонд, довнесение'
                          : 'Например: Инкассация, хоз. расходы'
                      }
                      value={cashReason}
                      onChange={(e) => setCashReason(e.target.value)}
                      disabled={cashBusy}
                    />
                  </label>
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="primary"
                    disabled={cashBusy}
                    onClick={() => void handleCashOperation(cashModal)}
                  >
                    {cashBusy ? 'Проведение…' : 'Подтвердить операцию'}
                  </button>
                  <button
                    type="button"
                    disabled={cashBusy}
                    onClick={() => setCashModal(null)}
                  >
                    Отмена
                  </button>
                </div>
              </section>
            )}

            <div className="shift-kpis">
              <div className="shift-kpi">
                <span>Выручка</span>
                <strong>{formatSom(activeMetrics?.totalRevenue ?? 0)}</strong>
                <small>Наличные, карта и QR</small>
              </div>
              <div className="shift-kpi">
                <span>Наличные</span>
                <strong>{formatSom(activeMetrics?.cashRevenue ?? 0)}</strong>
                <small>
                  В кассе сейчас {formatSom(shift.expectedCashMinor)}
                </small>
              </div>
              <div className="shift-kpi">
                <span>Карта и QR</span>
                <strong>{formatSom(activeMetrics?.cardRevenue ?? 0)}</strong>
                <small>Безналичные оплаты</small>
              </div>
              <div className="shift-kpi">
                <span>Возвраты</span>
                <strong>{formatSom(activeMetrics?.refundsTotal ?? 0)}</strong>
                <small>
                  {(activeMetrics?.repaymentsTotal ?? 0) > 0
                    ? `Погашено долгов: ${formatSom(activeMetrics?.repaymentsTotal ?? 0)}`
                    : 'Наличными и на карту'}
                </small>
              </div>
            </div>

            <section className="shift-card shift-moves">
              <div className="shift-card-head">
                <h2>Движение наличных</h2>
                <span>Все операции смены</span>
              </div>
              {loadingTx && <p className="muted">Загрузка операций…</p>}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Время</th>
                      <th>Операция</th>
                      <th>Комментарий</th>
                      <th className="num">Сумма</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{shiftTime(shift.openedAt)}</td>
                      <td>Размен на начало</td>
                      <td>Открытие смены</td>
                      <td className="num">
                        {formatSom(shift.openingCashMinor)}
                      </td>
                    </tr>
                    {(shift.salesCashMinor || 0) > 0 && (
                      <tr>
                        <td>с {shiftTime(shift.openedAt)}</td>
                        <td>Продажи наличными</td>
                        <td>За смену</td>
                        <td className="num plus">
                          +{formatSom(shift.salesCashMinor)}
                        </td>
                      </tr>
                    )}
                    {(shift.repaymentsCashMinor || 0) > 0 && (
                      <tr>
                        <td>с {shiftTime(shift.openedAt)}</td>
                        <td>Погашения долгов</td>
                        <td>Наличными</td>
                        <td className="num plus">
                          +{formatSom(shift.repaymentsCashMinor ?? 0)}
                        </td>
                      </tr>
                    )}
                    {(shift.refundsCashMinor || 0) > 0 && (
                      <tr>
                        <td>с {shiftTime(shift.openedAt)}</td>
                        <td>Возвраты</td>
                        <td>Наличными</td>
                        <td className="num minus">
                          −{formatSom(shift.refundsCashMinor)}
                        </td>
                      </tr>
                    )}
                    {transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td>{shiftTime(tx.createdAt)}</td>
                        <td>{tx.type === 'in' ? 'Внесение' : 'Изъятие'}</td>
                        <td>{tx.reason}</td>
                        <td
                          className={`num ${tx.type === 'in' ? 'plus' : 'minus'}`}
                        >
                          {tx.type === 'in' ? '+' : '−'}
                          {formatSom(tx.amountMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <aside className="shift-close" aria-label="Закрытие смены">
            <h2>Закрытие смены</h2>
            <dl className="shift-breakdown">
              <div>
                <dt>Размен</dt>
                <dd>{formatSom(shift.openingCashMinor)}</dd>
              </div>
              <div>
                <dt>+ Наличные продажи</dt>
                <dd>{formatSom(shift.salesCashMinor || 0)}</dd>
              </div>
              {(shift.repaymentsCashMinor || 0) > 0 && (
                <div>
                  <dt>+ Погашения долгов</dt>
                  <dd>{formatSom(shift.repaymentsCashMinor ?? 0)}</dd>
                </div>
              )}
              {(shift.cashInMinor || 0) > 0 && (
                <div>
                  <dt>+ Внесения</dt>
                  <dd>{formatSom(shift.cashInMinor ?? 0)}</dd>
                </div>
              )}
              <div>
                <dt>− Возвраты</dt>
                <dd>{formatSom(shift.refundsCashMinor || 0)}</dd>
              </div>
              <div>
                <dt>− Изъятия и расходы</dt>
                <dd>{formatSom(shift.cashOutMinor || 0)}</dd>
              </div>
              <div className="total">
                <dt>Должно быть в кассе</dt>
                <dd>{formatSom(shift.expectedCashMinor)}</dd>
              </div>
            </dl>

            <div className="shift-count">
              <div className="shift-count-label">
                <label htmlFor="actual-cash-input">Пересчитали наличные</label>
                <button
                  type="button"
                  className="pos-link-button"
                  onClick={() =>
                    setActual((shift.expectedCashMinor / 100).toFixed(2))
                  }
                >
                  Совпадает ({formatSom(shift.expectedCashMinor)})
                </button>
              </div>
              <div className="shift-count-input">
                <input
                  id="actual-cash-input"
                  aria-label="Фактические наличные, сом"
                  inputMode="decimal"
                  placeholder={(shift.expectedCashMinor / 100).toFixed(2)}
                  value={
                    closing.draft.submission
                      ? (
                          closing.draft.submission.body.actualCashMinor / 100
                        ).toFixed(2)
                      : actual
                  }
                  onChange={(e) => setActual(e.target.value)}
                  disabled={!!closing.draft.submission}
                />
                <span>сом</span>
              </div>
            </div>

            {liveDiscrepancy !== null && (
              <div
                className={`shift-verdict ${liveDiscrepancy === 0 ? 'ok' : liveDiscrepancy > 0 ? 'over' : 'short'}`}
                role="status"
              >
                {liveDiscrepancy === 0
                  ? 'Сходится, расхождений нет'
                  : liveDiscrepancy > 0
                    ? `Излишек в кассе: +${formatSom(liveDiscrepancy)}`
                    : `Недостача в кассе: ${formatSom(liveDiscrepancy)}`}
              </div>
            )}

            <button
              type="button"
              className={`button shift-expenses-btn${totalDetailedExpensesMinor > 0 ? ' filled' : ''}`}
              onClick={() => setExpenseModalOpen(true)}
            >
              <span>Детальный расход кассы</span>
              {totalDetailedExpensesMinor > 0 && (
                <b>
                  {formatSom(totalDetailedExpensesMinor)} ({activeExpenseCount})
                </b>
              )}
            </button>

            {/* Detailed Expenses Modal */}
            {expenseModalOpen && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.5)',
                  zIndex: 200,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1rem',
                }}
              >
                <div
                  style={{
                    background: '#fff',
                    borderRadius: '16px',
                    padding: '1.5rem',
                    width: 'min(100%, 480px)',
                    maxHeight: '90vh',
                    overflowY: 'auto',
                    boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '1rem',
                    }}
                  >
                    <h3 style={{ margin: 0 }}>Расходы кассы за смену</h3>
                    <button
                      type="button"
                      style={{
                        background: 'none',
                        border: 'none',
                        fontSize: '1.5rem',
                        cursor: 'pointer',
                        padding: '4px',
                      }}
                      onClick={() => setExpenseModalOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                  <p
                    className="muted"
                    style={{ fontSize: '0.85rem', marginTop: 0 }}
                  >
                    Укажите расходы (обед, доставка, хознужды). Статьи
                    запоминаются для следующих смен.
                  </p>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      marginBottom: '1rem',
                    }}
                  >
                    {expenseItems.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 100px 36px',
                          gap: '6px',
                          alignItems: 'center',
                        }}
                      >
                        <input
                          type="text"
                          placeholder="Статья расхода"
                          value={item.reason}
                          onChange={(e) => {
                            const next = [...expenseItems];
                            next[idx].reason = e.target.value;
                            setExpenseItems(next);
                          }}
                        />
                        <input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={item.amount}
                          onChange={(e) => {
                            const next = [...expenseItems];
                            next[idx].amount = e.target.value;
                            setExpenseItems(next);
                          }}
                        />
                        <button
                          type="button"
                          style={{
                            background: '#fee2e2',
                            color: '#991b1b',
                            border: 'none',
                            borderRadius: '6px',
                            height: '38px',
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            setExpenseItems(
                              expenseItems.filter((_, i) => i !== idx),
                            );
                          }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '1.25rem',
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        background: '#f1f5f9',
                        border: '1px dashed #cbd5e1',
                        borderRadius: '6px',
                        padding: '6px 12px',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                      }}
                      onClick={() =>
                        setExpenseItems([
                          ...expenseItems,
                          { reason: '', amount: '' },
                        ])
                      }
                    >
                      + Добавить строку
                    </button>
                    <strong>
                      Всего: {formatSom(totalDetailedExpensesMinor)}
                    </strong>
                  </div>

                  <button
                    type="button"
                    className="primary"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setExpenseModalOpen(false);
                      storeTemplates(
                        shopId,
                        expenseItems
                          .map((e) => e.reason)
                          .filter((r) => r.trim().length > 0),
                      );
                    }}
                  >
                    Готово
                  </button>
                </div>
              </div>
            )}

            <label className="shift-comment">
              Комментарий к закрытию
              <textarea
                maxLength={500}
                placeholder="Укажите причину расхождения или примечание"
                value={closing.draft.submission?.body.comment ?? comment}
                onChange={(e) => setComment(e.target.value)}
                disabled={!!closing.draft.submission}
                rows={2}
              />
            </label>
            <p className="shift-hint">
              Если сумма не совпадёт, мы покажем разницу и попросим указать
              причину. Закрытую смену изменить нельзя.
            </p>

            <button
              className="shift-close-btn"
              disabled={
                closing.busy ||
                closing.blocked ||
                !closing.online ||
                !!opening.draft.submission
              }
              onClick={() => void submitClose()}
            >
              {closing.draft.submission
                ? 'Повторить закрытие'
                : 'Закрыть смену'}
            </button>
          </aside>
        </div>
      ) : (
        /* ================= CLOSED SHIFT VIEW ================= */
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
        >
          {/* Previous Closed Shift Summary (if available) */}
          {closedShift && (
            <section
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '14px',
                padding: '1.25rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  flexWrap: 'wrap',
                  gap: '8px',
                  marginBottom: '12px',
                }}
              >
                <div>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#64748b',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    Итоги последней смены
                  </span>
                  <h3 style={{ margin: '2px 0 0', fontSize: '1.15rem' }}>
                    Смена закрыта{' '}
                    {closedShift.closedAt && formatDate(closedShift.closedAt)}
                  </h3>
                </div>
                <span
                  style={{
                    fontSize: '0.8rem',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    fontWeight: 600,
                    background:
                      (closedShift.discrepancyMinor ?? 0) === 0
                        ? '#f0fdf4'
                        : '#fef2f2',
                    color:
                      (closedShift.discrepancyMinor ?? 0) === 0
                        ? '#166534'
                        : '#991b1b',
                    border: `1px solid ${
                      (closedShift.discrepancyMinor ?? 0) === 0
                        ? '#bbf7d0'
                        : '#fecaca'
                    }`,
                  }}
                >
                  {(closedShift.discrepancyMinor ?? 0) === 0
                    ? 'Сходится (0 сом)'
                    : `Расхождение: ${formatSom(closedShift.discrepancyMinor ?? 0)}`}
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '10px',
                  background: '#f8fafc',
                  padding: '12px',
                  borderRadius: '10px',
                }}
              >
                <div>
                  <small className="muted">Выручка за смену</small>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                    {formatSom(closedRevenue)}
                  </div>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      color: '#64748b',
                      marginTop: '2px',
                    }}
                  >
                    Нал: {formatSom(closedShift.salesCashMinor)} • Карта:{' '}
                    {formatSom(closedShift.salesCardMinor)}
                  </div>
                </div>
                <div>
                  <small className="muted">Сдано в кассу (факт)</small>
                  <div
                    style={{
                      fontSize: '1.15rem',
                      fontWeight: 700,
                      color: '#065f46',
                    }}
                  >
                    {formatSom(
                      closedShift.actualCashMinor ??
                        closedShift.expectedCashMinor,
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      color: '#64748b',
                      marginTop: '2px',
                    }}
                  >
                    Ожидалось: {formatSom(closedShift.expectedCashMinor)}
                  </div>
                </div>
                {(closedShift.cashOutMinor ?? 0) > 0 && (
                  <div>
                    <small className="muted">Расходы кассы</small>
                    <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                      {formatSom(closedShift.cashOutMinor ?? 0)}
                    </div>
                  </div>
                )}
              </div>
              {closedShift.comment && (
                <p
                  className="muted"
                  style={{
                    fontSize: '0.825rem',
                    margin: '8px 0 0',
                    fontStyle: 'italic',
                  }}
                >
                  💬 «{closedShift.comment}»
                </p>
              )}
            </section>
          )}

          {/* Open New Shift Form */}
          {!opening.draft.submission && !s.loading && (
            <section
              className="panel form-panel"
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '14px',
                padding: '1.25rem',
              }}
            >
              <h2 style={{ marginTop: 0, fontSize: '1.35rem' }}>
                Открыть смену
              </h2>
              <p
                className="muted"
                style={{ marginTop: '-0.25rem', marginBottom: '1rem' }}
              >
                Укажите начальную сумму наличных в денежном ящике.
              </p>
              {freeRegisters.length > 1 && (
                <label>
                  Касса
                  <select
                    value={chosenRegister}
                    onChange={(e) => setRegisterId(e.target.value)}
                  >
                    {freeRegisters.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Начальные наличные, сом
                <input
                  inputMode="decimal"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  placeholder="0.00"
                />
              </label>
              <button
                className="primary"
                style={{ width: '100%', padding: '12px', fontSize: '1rem' }}
                disabled={opening.busy || opening.blocked || !opening.online}
                onClick={() => void open()}
              >
                Открыть смену
              </button>
            </section>
          )}
        </div>
      )}

      {isOwner && registers.length > 0 && (
        <RegistersPanel
          shopId={shopId}
          registers={registers}
          onChange={setRegisters}
        />
      )}

      {[opening, closing].map((doc, i) => (
        <div key={i}>
          {doc.error && (
            <p role="alert" className="error">
              {doc.error}
            </p>
          )}
          {doc.blocked && (
            <button onClick={doc.reload}>Обновить черновик</button>
          )}
          {doc.draft.submission && (
            <p className="notice">
              Результат неизвестен. Повтор использует прежние данные.
            </p>
          )}
        </div>
      ))}
    </>
  );
}

export default function ShiftPage() {
  const { shopId } = useParams(),
    s = useSession();
  if (!s.user || !shopId) return null;
  return (
    <ShiftWorkspace
      key={shopId + s.user.userId}
      shopId={shopId}
      userId={s.user.userId}
    />
  );
}
