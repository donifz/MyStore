/**
 * Measured goods are counted in whole steps of 1/100 kg, m or l, so quantity ×
 * unit price stays exact integer arithmetic in every stock and money document.
 * Prices of measured goods are stored per step: 350 som/kg is 350 tyiyn.
 */
export const UNITS = ['piece', 'kg', 'm', 'l'] as const;
export type Unit = (typeof UNITS)[number];
const LABELS: Record<Unit, string> = {
  piece: 'шт.',
  kg: 'кг',
  m: 'м',
  l: 'л',
};
export const unitScale = (unit?: Unit | null) =>
  !unit || unit === 'piece' ? 1 : 100;
export const formatQuantity = (quantity: number, unit?: Unit | null) =>
  `${(quantity / unitScale(unit)).toLocaleString('ru-RU')} ${LABELS[unit ?? 'piece']}`;
/** SQL for the same scale; `alias` is the variants table. */
export const unitScaleSql = (alias: string) =>
  `(CASE WHEN ${alias}.unit='piece' THEN 1 ELSE 100 END)`;
