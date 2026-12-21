import { parseSom, formatSom } from './money';

/**
 * Goods sold by weight, length or volume are counted in steps of 1/100 kg, m
 * or l, and their stored prices are per step. This file is the only place that
 * turns steps into what people read and type.
 */
export type Unit = 'piece' | 'kg' | 'm' | 'l';
export const UNIT_OPTIONS: { value: Unit; label: string }[] = [
  { value: 'piece', label: 'Штуки' },
  { value: 'kg', label: 'Вес, кг' },
  { value: 'm', label: 'Длина, м' },
  { value: 'l', label: 'Объём, л' },
];
const LABELS: Record<Unit, string> = {
  piece: 'шт.',
  kg: 'кг',
  m: 'м',
  l: 'л',
};
export const isMeasured = (unit?: Unit) => !!unit && unit !== 'piece';
export const unitLabel = (unit?: Unit) => LABELS[unit ?? 'piece'];
export const unitScale = (unit?: Unit) => (isMeasured(unit) ? 100 : 1);
/** «1,35»: the number alone, for inputs and compact tables. */
export const quantityText = (quantity: number, unit?: Unit) =>
  isMeasured(unit)
    ? String(quantity / 100).replace('.', ',')
    : String(quantity);
export const formatQuantity = (quantity: number, unit?: Unit) =>
  `${quantityText(quantity, unit)} ${unitLabel(unit)}`;
/** Price of one piece, kilogram, metre or litre. */
export const priceOf = (minor: number, unit?: Unit) => minor * unitScale(unit);
export const formatUnitPrice = (minor: number, unit?: Unit) =>
  formatSom(priceOf(minor, unit)) +
  (isMeasured(unit) ? `/${unitLabel(unit)}` : '');

export function parseQuantity(text: string, unit?: Unit): number {
  const clean = text.trim().replace(',', '.');
  if (!isMeasured(unit)) {
    if (!/^\d+$/.test(clean)) throw new Error('Введите целое количество.');
    return Number(clean);
  }
  if (!/^\d+(\.\d{1,2})?$/.test(clean))
    throw new Error('Введите количество с точностью до сотых, например 0,35.');
  const [whole, part = ''] = clean.split('.');
  return Number(whole) * 100 + Number(part.padEnd(2, '0'));
}

/** Reads a price per piece, kg, m or l and returns the stored price. */
export function parseUnitPrice(text: string, unit?: Unit): number {
  const minor = parseSom(text);
  if (!isMeasured(unit)) return minor;
  if (minor % 100 !== 0)
    throw new Error(
      `Цена за ${unitLabel(unit)} указывается в целых сомах, без тыйынов.`,
    );
  return minor / 100;
}
