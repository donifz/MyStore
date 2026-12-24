import { formatQuantity } from '../api/units';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorText } from '../api/client';
import { formatSom } from '../api/money';
import { FinancialSummary } from '../api/types';

const money = (n: number) => formatSom(n);

function DonutChart({
  title,
  primaryLabel,
  primaryMinor,
  primaryColor,
  secondaryLabel,
  secondaryMinor,
  secondaryColor,
}: {
  title: string;
  primaryLabel: string;
  primaryMinor: number;
  primaryColor: string;
  secondaryLabel: string;
  secondaryMinor: number;
  secondaryColor: string;
}) {
  const total = Math.max(0, primaryMinor) + Math.max(0, secondaryMinor);
  const primaryPct = total > 0 ? Math.round((primaryMinor / total) * 100) : 0;
  const secondaryPct = total > 0 ? 100 - primaryPct : 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const primaryDash = total > 0 ? (primaryMinor / total) * circumference : 0;

  return (
    <div className="analytics-donut-block">
      <h3>{title}</h3>
      <div className="analytics-donut-row">
        <svg
          width="116"
          height="116"
          viewBox="0 0 116 116"
          aria-label={title}
          role="img"
        >
          <circle
            cx="58"
            cy="58"
            r={radius}
            fill="none"
            stroke={total > 0 ? secondaryColor : '#f0eee9'}
            strokeWidth="14"
          />
          {total > 0 && primaryDash > 0 && (
            <circle
              cx="58"
              cy="58"
              r={radius}
              fill="none"
              stroke={primaryColor}
              strokeWidth="14"
              strokeDasharray={`${primaryDash} ${circumference}`}
              transform="rotate(-90 58 58)"
              strokeLinecap="butt"
            />
          )}
          <text
            x="58"
            y="55"
            textAnchor="middle"
            fontSize="16"
            fontWeight="700"
            fill="#14181b"
          >
            {total > 0 ? `${primaryPct}%` : '0%'}
          </text>
          <text x="58" y="71" textAnchor="middle" fontSize="10" fill="#5f6b72">
            {primaryLabel}
          </text>
        </svg>
        <div className="analytics-legend">
          <div className="analytics-legend-item">
            <span
              className="analytics-dot"
              style={{ background: primaryColor }}
            />
            <div>
              <strong>
                {primaryLabel} ({primaryPct}%)
              </strong>
              <small className="muted">{money(primaryMinor)}</small>
            </div>
          </div>
          <div className="analytics-legend-item">
            <span
              className="analytics-dot"
              style={{ background: secondaryColor }}
            />
            <div>
              <strong>
                {secondaryLabel} ({secondaryPct}%)
              </strong>
              <small className="muted">{money(secondaryMinor)}</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

type Period = 'all' | 'today' | 'week' | 'month' | 'custom';

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function rangeQuery(from?: string, to?: string) {
  const query = new URLSearchParams();
  if (from) query.set('from', new Date(from + 'T00:00:00').toISOString());
  if (to) query.set('to', new Date(to + 'T23:59:59.999').toISOString());
  return query.toString();
}

// The same number of days right before the chosen period, for comparison.
function previousRange(from: string, to: string) {
  const start = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));
  return { from: isoDay(prevStart), to: isoDay(prevEnd) };
}

function Delta({ now, before }: { now: number; before?: number }) {
  if (before === undefined) return null;
  if (before === 0)
    return now === 0 ? (
      <span className="reports-delta">без изменений</span>
    ) : null;
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  if (pct === 0) return <span className="reports-delta">без изменений</span>;
  return (
    <span className={`reports-delta ${pct > 0 ? 'up' : 'down'}`}>
      {pct > 0 ? '↑' : '↓'} {Math.abs(pct)}% к прошлому периоду
    </span>
  );
}

const weekdayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export default function ReportsPage() {
  const { shopId = '' } = useParams();
  const [data, setData] = useState<FinancialSummary | null>(null);
  const [previous, setPrevious] = useState<FinancialSummary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadSummary = useCallback(
    async (from?: string, to?: string) => {
      setLoading(true);
      setError('');
      try {
        const qs = rangeQuery(from, to);
        const res = await api<FinancialSummary>(
          `/shops/${shopId}/reports/summary${qs ? '?' + qs : ''}`,
        );
        setData(res);
        setPrevious(null);
        if (from && to) {
          const prev = previousRange(from, to);
          api<FinancialSummary>(
            `/shops/${shopId}/reports/summary?${rangeQuery(prev.from, prev.to)}`,
          )
            .then(setPrevious)
            .catch(() => setPrevious(null));
        }
      } catch (e) {
        setError(errorText(e));
      } finally {
        setLoading(false);
      }
    },
    [shopId],
  );

  useEffect(() => {
    void loadSummary(fromDate, toDate);
  }, [shopId, loadSummary]);

  function handleApplyFilter(e: React.FormEvent) {
    e.preventDefault();
    void loadSummary(fromDate, toDate);
  }

  function handleResetFilter() {
    setPeriod('all');
    setFromDate('');
    setToDate('');
    void loadSummary('', '');
  }

  function applyPreset(next: Exclude<Period, 'all' | 'custom'>) {
    const now = new Date();
    const to = isoDay(now);
    let from = to;
    if (next === 'month') {
      from = `${to.slice(0, 8)}01`;
    } else if (next === 'week') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      from = isoDay(start);
    }
    setPeriod(next);
    setFromDate(from);
    setToDate(to);
    void loadSummary(from, to);
  }

  const exportQs = rangeQuery(fromDate, toDate);
  const periodLabel =
    period === 'all' && !fromDate && !toDate
      ? 'За всё время'
      : fromDate && toDate
        ? `${fromDate.slice(8, 10)}.${fromDate.slice(5, 7)} — ${toDate.slice(8, 10)}.${toDate.slice(5, 7)}.${toDate.slice(0, 4)}`
        : 'Выбранный период';

  const checks = data
    ? (data.posSalesCount ?? 0) + (data.onlineSalesCount ?? 0)
    : 0;
  const prevChecks = previous
    ? (previous.posSalesCount ?? 0) + (previous.onlineSalesCount ?? 0)
    : 0;
  const avgCheck =
    data && checks > 0 ? Math.round(data.salesMinor / checks) : 0;
  const prevAvgCheck =
    previous && prevChecks > 0
      ? Math.round(previous.salesMinor / prevChecks)
      : 0;
  const gross = data
    ? (data.grossAfterLoyaltyMinor ?? data.grossProfitMinor)
    : 0;
  const net = data ? (data.netProfitMinor ?? gross) : 0;
  const marginPct =
    data && data.revenueMinor > 0
      ? Math.round((data.grossProfitMinor / data.revenueMinor) * 100)
      : 0;

  const series = data?.dailySeries ?? [];
  const weekdays = weekdayNames.map((name, day) => {
    const rows = series.filter(
      (d) =>
        d.day.length === 10 && new Date(d.day + 'T12:00:00').getDay() === day,
    );
    const sales = rows.reduce((a, d) => a + d.salesMinor, 0);
    const count = rows.reduce((a, d) => a + d.salesCount, 0);
    return { name, avg: count > 0 ? Math.round(sales / count) : 0 };
  });
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0].map((i) => weekdays[i]);
  const maxWeekday = Math.max(1, ...weekdayOrder.map((w) => w.avg));
  // Show a full working day, with empty hours as zero, not just busy hours.
  const hourly = data?.hourlySeries ?? [];
  const firstHour = Math.min(8, ...hourly.map((h) => h.hour));
  const lastHour = Math.max(21, ...hourly.map((h) => h.hour));
  const hours =
    hourly.length === 0
      ? []
      : Array.from({ length: lastHour - firstHour + 1 }, (_, i) => {
          const hour = firstHour + i;
          return (
            hourly.find((h) => h.hour === hour) ?? {
              hour,
              netMinor: 0,
              salesCount: 0,
            }
          );
        });
  const maxHour = Math.max(1, ...hours.map((h) => h.netMinor));

  return (
    <section className="reports-page page-stack">
      <div className="page-heading reports-heading">
        <div>
          <p className="eyebrow">Финансы и склад</p>
          <h1>Отчёты</h1>
          <p className="muted reports-period-label">{periodLabel}</p>
        </div>
        <div className="reports-period" role="group" aria-label="Период">
          <button
            type="button"
            className={period === 'today' ? 'active' : ''}
            aria-pressed={period === 'today'}
            onClick={() => applyPreset('today')}
            disabled={loading}
          >
            Сегодня
          </button>
          <button
            type="button"
            className={period === 'week' ? 'active' : ''}
            aria-pressed={period === 'week'}
            onClick={() => applyPreset('week')}
            disabled={loading}
          >
            7 дней
          </button>
          <button
            type="button"
            className={period === 'month' ? 'active' : ''}
            aria-pressed={period === 'month'}
            onClick={() => applyPreset('month')}
            disabled={loading}
          >
            Месяц
          </button>
          <button
            type="button"
            className={period === 'custom' ? 'active' : ''}
            aria-pressed={period === 'custom'}
            onClick={() => setPeriod('custom')}
          >
            Период…
          </button>
        </div>
      </div>

      {period === 'custom' && (
        <form
          onSubmit={handleApplyFilter}
          className="panel form-panel reports-filter"
        >
          <label style={{ margin: 0 }}>
            Период с
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label style={{ margin: 0 }}>
            Период по
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </label>
          <div className="reports-filter-actions">
            <button type="submit" className="primary" disabled={loading}>
              Применить
            </button>
            <button
              type="button"
              onClick={handleResetFilter}
              disabled={loading}
            >
              Сбросить
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {loading && !data && <p className="loading">Загрузка отчёта…</p>}

      {data && (
        <>
          <div className="reports-kpis">
            <article className="panel reports-kpi">
              <small>Выручка за вычетом возвратов</small>
              <strong>{money(data.revenueMinor)}</strong>
              <span className="muted">
                {checks.toLocaleString('ru-RU')} чеков и заказов
              </span>
              <Delta now={data.revenueMinor} before={previous?.revenueMinor} />
            </article>
            <article className="panel reports-kpi">
              <small>Валовая прибыль</small>
              <strong>{money(gross)}</strong>
              <span className="muted">после бонусов · маржа {marginPct}%</span>
              <Delta
                now={gross}
                before={
                  previous
                    ? (previous.grossAfterLoyaltyMinor ??
                      previous.grossProfitMinor)
                    : undefined
                }
              />
            </article>
            <article className="panel reports-kpi accent">
              <small>Чистая прибыль</small>
              <strong>{money(net)}</strong>
              <span>после расходов из кассы</span>
              <Delta
                now={net}
                before={
                  previous
                    ? (previous.netProfitMinor ??
                      previous.grossAfterLoyaltyMinor ??
                      previous.grossProfitMinor)
                    : undefined
                }
              />
            </article>
            <article className="panel reports-kpi">
              <small>Средний чек</small>
              <strong>{money(avgCheck)}</strong>
              <span className="muted">
                возвраты {money(data.returnsMinor)} · {data.returnsCount ?? 0}{' '}
                шт.
              </span>
              <Delta
                now={avgCheck}
                before={previous ? prevAvgCheck : undefined}
              />
            </article>
          </div>

          <div className="analytics-grid reports-row-wide">
            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Динамика за период</p>
                  <h2>Продажи и возвраты по дням</h2>
                </div>
                <div className="analytics-inline-legend">
                  <span>
                    <i className="analytics-dot reports-dot-sale" />
                    Продажи
                  </span>
                  <span>
                    <i className="analytics-dot reports-dot-return" />
                    Возвраты
                  </span>
                </div>
              </div>
              {(() => {
                const rows =
                  series.length > 0
                    ? series
                    : [
                        {
                          day: 'Итого',
                          salesMinor: data.salesMinor,
                          returnsMinor: data.returnsMinor,
                          netMinor: data.revenueMinor,
                          salesCount: checks,
                        },
                      ];
                const maxVal = Math.max(
                  1,
                  ...rows.map((d) => Math.max(d.salesMinor, d.returnsMinor)),
                );
                const best = rows.reduce((a, d) =>
                  d.salesMinor > a.salesMinor ? d : a,
                );
                return (
                  <>
                    <div className="analytics-daily-chart">
                      {rows.map((d) => {
                        const saleH = Math.max(
                          4,
                          Math.round((d.salesMinor / maxVal) * 160),
                        );
                        const retH =
                          d.returnsMinor > 0
                            ? Math.max(
                                4,
                                Math.round((d.returnsMinor / maxVal) * 160),
                              )
                            : 0;
                        const label =
                          d.day.length === 10
                            ? `${d.day.slice(8, 10)}.${d.day.slice(5, 7)}`
                            : d.day;
                        return (
                          <div className="analytics-day-col" key={d.day}>
                            <div
                              className="analytics-day-bars"
                              title={`${d.day}: продажи ${money(d.salesMinor)}, возвраты ${money(d.returnsMinor)}`}
                            >
                              <span
                                className={`analytics-bar-sale${d === best && d.salesMinor > 0 ? ' best' : ''}`}
                                style={{ height: `${saleH}px` }}
                              />
                              {retH > 0 && (
                                <span
                                  className="analytics-bar-return"
                                  style={{ height: `${retH}px` }}
                                />
                              )}
                            </div>
                            <small>{label}</small>
                          </div>
                        );
                      })}
                    </div>
                    {best.salesMinor > 0 && best.day.length === 10 && (
                      <p className="muted reports-note">
                        Лучший день {best.day.slice(8, 10)}.
                        {best.day.slice(5, 7)} · {money(best.salesMinor)}
                      </p>
                    )}
                  </>
                );
              })()}
            </section>

            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Распределение потоков</p>
                  <h2>Каналы продаж и оплата</h2>
                </div>
              </div>
              <div className="analytics-donuts-wrap">
                <DonutChart
                  title="Каналы продаж"
                  primaryLabel="Касса (POS)"
                  primaryMinor={data.posSalesMinor ?? 0}
                  primaryColor="#0e6b4e"
                  secondaryLabel="Онлайн"
                  secondaryMinor={data.onlineSalesMinor ?? 0}
                  secondaryColor="#a9d3c1"
                />
                <DonutChart
                  title="Способы оплаты"
                  primaryLabel="Наличные"
                  primaryMinor={data.cashReceivedMinor}
                  primaryColor="#0e6b4e"
                  secondaryLabel="Карта"
                  secondaryMinor={data.cardReceivedMinor}
                  secondaryColor="#5bae8e"
                />
              </div>
              <p className="muted reports-note">
                Получено оплат{' '}
                {money(data.paymentsReceivedMinor - data.paymentsRefundedMinor)}
              </p>
            </section>
          </div>

          <div className="analytics-grid reports-row-three">
            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Прибыль</p>
                  <h2>Из чего сложилась прибыль</h2>
                </div>
              </div>
              <dl className="reports-pnl">
                <div>
                  <dt>Валовые продажи</dt>
                  <dd>{money(data.salesMinor)}</dd>
                </div>
                <div className="pnl-minus">
                  <dt>Возвраты</dt>
                  <dd>−{money(data.returnsMinor)}</dd>
                </div>
                <div className="pnl-total">
                  <dt>Выручка</dt>
                  <dd>{money(data.revenueMinor)}</dd>
                </div>
                <div className="pnl-minus">
                  <dt>Себестоимость проданного</dt>
                  <dd>−{money(data.costOfGoodsMinor)}</dd>
                </div>
                <div className="pnl-minus">
                  <dt>Скидка бонусами</dt>
                  <dd>−{money(data.loyaltyRedeemedMinor ?? 0)}</dd>
                </div>
                <div className="pnl-total">
                  <dt>Валовая прибыль</dt>
                  <dd>{money(gross)}</dd>
                </div>
                <div className="pnl-minus">
                  <dt>Расходы из кассы</dt>
                  <dd>−{money(data.cashExpensesMinor ?? 0)}</dd>
                </div>
                <div className="pnl-total pnl-net">
                  <dt>Чистая прибыль</dt>
                  <dd>{money(net)}</dd>
                </div>
              </dl>
            </section>

            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Эффективность</p>
                  <h2>Структура выручки и маржинальность</h2>
                </div>
              </div>
              {(() => {
                const profit = Math.max(0, data.grossProfitMinor);
                const cost = Math.max(0, data.costOfGoodsMinor);
                const ret = Math.max(0, data.returnsMinor);
                const denom = Math.max(1, profit + cost + ret);
                const returnRatePct =
                  data.salesMinor > 0
                    ? Math.round((ret / data.salesMinor) * 100)
                    : 0;
                return (
                  <div className="analytics-margin-stack">
                    <div className="analytics-kpi-pills">
                      <div className="analytics-kpi-pill">
                        <span>Маржинальность</span>
                        <strong>{marginPct}%</strong>
                      </div>
                      <div className="analytics-kpi-pill">
                        <span>Доля возвратов</span>
                        <strong>{returnRatePct}%</strong>
                      </div>
                    </div>
                    <div
                      className="analytics-stacked-bar"
                      role="img"
                      aria-label="Структура валовых продаж"
                    >
                      <span
                        className="reports-seg-profit"
                        style={{ width: `${(profit / denom) * 100}%` }}
                        title={`Валовая прибыль: ${money(data.grossProfitMinor)}`}
                      />
                      <span
                        className="reports-seg-cost"
                        style={{ width: `${(cost / denom) * 100}%` }}
                        title={`Себестоимость: ${money(data.costOfGoodsMinor)}`}
                      />
                      <span
                        className="reports-seg-return"
                        style={{ width: `${(ret / denom) * 100}%` }}
                        title={`Возвраты: ${money(data.returnsMinor)}`}
                      />
                    </div>
                    <div className="analytics-inline-legend">
                      <span>
                        <i className="analytics-dot reports-seg-profit" />
                        Прибыль {money(data.grossProfitMinor)}
                      </span>
                      <span>
                        <i className="analytics-dot reports-seg-cost" />
                        Себестоимость {money(data.costOfGoodsMinor)}
                      </span>
                      <span>
                        <i className="analytics-dot reports-seg-return" />
                        Возвраты {money(data.returnsMinor)}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </section>

            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Покупатели</p>
                  <h2>Средний чек по дням недели</h2>
                </div>
              </div>
              <div
                className="reports-columns"
                role="img"
                aria-label="Средний чек по дням недели"
              >
                {weekdayOrder.map((w) => (
                  <span key={w.name}>
                    <small>{w.avg > 0 ? Math.round(w.avg / 100) : ''}</small>
                    <i
                      style={{
                        height: `${w.avg > 0 ? Math.max(6, Math.round((w.avg / maxWeekday) * 100)) : 2}%`,
                      }}
                      className={w.avg === maxWeekday ? 'best' : ''}
                    />
                    <b>{w.name}</b>
                  </span>
                ))}
              </div>
            </section>
          </div>

          <div className="analytics-grid reports-row-wide">
            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Товарная аналитика</p>
                  <h2>Топ товаров и категорий по выручке</h2>
                </div>
              </div>
              {data.topProducts && data.topProducts.length > 0 ? (
                <ol className="reports-top">
                  {data.topProducts.map((p) => (
                    <li key={p.id}>
                      <span>
                        <strong>
                          {p.name} ({formatQuantity(p.quantitySold, p.unit)})
                        </strong>
                        <small className="muted">
                          прибыль {money(p.profitMinor)}
                        </small>
                      </span>
                      <b>{money(p.revenueMinor)}</b>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted">
                  Рейтинг товаров по выручке заполняется по мере проведения
                  продаж в выбранном периоде.
                </p>
              )}
              {data.categoryShare && data.categoryShare.length > 0 && (
                <div className="reports-categories">
                  <small className="eyebrow">Выручка по категориям</small>
                  {(() => {
                    const max = Math.max(
                      1,
                      ...data.categoryShare.map((c) => c.revenueMinor),
                    );
                    return data.categoryShare.map((c) => (
                      <div key={c.category} className="reports-bar-row">
                        <span>
                          {c.category}
                          <b>{money(c.revenueMinor)}</b>
                        </span>
                        <i>
                          <i
                            style={{
                              width: `${Math.max(3, Math.round((c.revenueMinor / max) * 100))}%`,
                            }}
                          />
                        </i>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </section>

            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Касса и долги</p>
                  <h2>Касса и склад</h2>
                </div>
              </div>
              <dl className="reports-pnl compact">
                <div>
                  <dt>Расходы из кассы</dt>
                  <dd>{money(data.cashExpensesMinor ?? 0)}</dd>
                </div>
                <div className={data.cashDiscrepancyMinor ? 'pnl-warn' : ''}>
                  <dt>Расхождение кассы</dt>
                  <dd>{money(data.cashDiscrepancyMinor)}</dd>
                </div>
                <div>
                  <dt>Закрытых смен</dt>
                  <dd>{data.closedShifts}</dd>
                </div>
                <div>
                  <dt>Остаток долгов покупателей</dt>
                  <dd>{money(data.outstandingCreditMinor ?? 0)}</dd>
                </div>
                <div>
                  <dt>Погашение долгов за период</dt>
                  <dd>{money(data.creditRepaymentsMinor ?? 0)}</dd>
                </div>
                <div>
                  <dt>Онлайн-заказов выдано</dt>
                  <dd>
                    {data.issuedOrders} · {money(data.issuedOrdersMinor ?? 0)}
                  </dd>
                </div>
                <div>
                  <dt>Открытых заказов</dt>
                  <dd>{data.openOrders}</dd>
                </div>
                <div className={data.lowStockCount ? 'pnl-warn' : ''}>
                  <dt>
                    <Link to="../products">Товаров с низким остатком</Link>
                  </dt>
                  <dd>{data.lowStockCount}</dd>
                </div>
              </dl>
            </section>
          </div>

          {hours.length > 0 && (
            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Когда покупают</p>
                  <h2>Выручка по часам</h2>
                </div>
              </div>
              <div
                className="reports-columns hours"
                role="img"
                aria-label="Выручка по часам"
              >
                {hours.map((h) => (
                  <span key={h.hour}>
                    <small>{h.salesCount || ''}</small>
                    <i
                      style={{
                        height: `${Math.max(2, Math.round((h.netMinor / maxHour) * 100))}%`,
                      }}
                      className={h.netMinor === maxHour ? 'best' : ''}
                    />
                    <b>{h.hour % 3 === 0 ? h.hour : ''}</b>
                  </span>
                ))}
              </div>
              <p className="muted reports-note">
                Над столбцом — число чеков за час
              </p>
            </section>
          )}

          <section
            className="reports-inventory-overview"
            aria-label="Товары на складе"
          >
            <div className="reports-inventory-heading">
              <div>
                <p className="eyebrow">Текущий склад</p>
                <h2>Товары на складе</h2>
              </div>
              <span className="muted">
                На данный момент · не зависит от периода продаж
              </span>
            </div>
            <div className="reports-inventory-grid">
              <article className="panel reports-inventory-card">
                <small>Количество товаров</small>
                <strong>
                  {data.physicalUnits.toLocaleString('ru-RU')} шт.
                </strong>
                <span className="muted">
                  {data.stockedVariantsCount.toLocaleString('ru-RU')} товарных
                  позиций · {data.reservedUnits.toLocaleString('ru-RU')} шт. в
                  резерве
                </span>
              </article>
              <article className="panel reports-inventory-card">
                <small>Стоимость по закупке</small>
                <strong>{money(data.stockValueMinor)}</strong>
                <span className="muted">Себестоимость текущих остатков</span>
              </article>
              <article className="panel reports-inventory-card">
                <small>Стоимость по продаже</small>
                <strong>{money(data.stockRetailValueMinor)}</strong>
                <span className="muted">По действующим ценам продажи</span>
              </article>
              <article className="panel reports-inventory-card">
                <small>Потенциальная разница</small>
                <strong>
                  {money(data.stockRetailValueMinor - data.stockValueMinor)}
                </strong>
                <span className="muted">
                  Не фактическая прибыль; без расходов и скидок
                </span>
              </article>
            </div>
          </section>

          {data.expenseCategories && data.expenseCategories.length > 0 && (
            <section className="panel analytics-card">
              <div className="analytics-card-head">
                <div>
                  <p className="eyebrow">Расходы из кассы</p>
                  <h2>Статьи расходов за период</h2>
                </div>
                <div className="analytics-inline-legend">
                  <span>
                    Всего расходов:{' '}
                    <strong>{money(data.cashExpensesMinor ?? 0)}</strong>
                  </span>
                </div>
              </div>
              <div className="reports-categories">
                {(() => {
                  const maxExp = Math.max(
                    1,
                    ...data.expenseCategories.map((c) => c.totalMinor),
                  );
                  return data.expenseCategories.map((c, i) => (
                    <div key={i} className="reports-bar-row expense">
                      <span>
                        {c.reason} · {c.count}{' '}
                        {c.count === 1 ? 'выплата' : 'выплат'}
                        <b>{money(c.totalMinor)}</b>
                      </span>
                      <i>
                        <i
                          style={{
                            width: `${Math.max(4, Math.round((c.totalMinor / maxExp) * 100))}%`,
                          }}
                        />
                      </i>
                    </div>
                  ));
                })()}
              </div>
            </section>
          )}
        </>
      )}

      <p className="muted reports-explanation">
        Валовая прибыль не учитывает аренду, зарплаты, налоги и другие расходы
        бизнеса.
      </p>

      <div className="panel reports-export">
        <h2>Скачать CSV</h2>
        <div className="actions">
          {['products', 'stock', 'sales', 'orders'].map((kind) => (
            <a
              className="button secondary"
              key={kind}
              href={`/api/shops/${shopId}/reports/export/${kind}.csv${
                (kind === 'sales' || kind === 'orders') && exportQs
                  ? '?' + exportQs
                  : ''
              }`}
            >
              {kind === 'products'
                ? 'Товары'
                : kind === 'stock'
                  ? 'Остатки'
                  : kind === 'sales'
                    ? 'Продажи'
                    : 'Заказы'}
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
