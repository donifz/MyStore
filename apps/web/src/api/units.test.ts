import { expect, it } from 'vitest';
import {
  formatQuantity,
  formatUnitPrice,
  parseQuantity,
  parseUnitPrice,
} from './units';

it('keeps pieces unchanged', () => {
  expect(parseQuantity('3')).toBe(3);
  expect(() => parseQuantity('1,5')).toThrow();
  expect(parseUnitPrice('19,90')).toBe(1990);
  expect(formatQuantity(3)).toBe('3 шт.');
});

it('converts kilograms exactly', () => {
  expect(parseQuantity('1,35', 'kg')).toBe(135);
  expect(parseQuantity('0.3', 'kg')).toBe(30);
  expect(parseQuantity('2', 'kg')).toBe(200);
  expect(() => parseQuantity('0,355', 'kg')).toThrow();
  expect(parseUnitPrice('350', 'kg')).toBe(350);
  expect(() => parseUnitPrice('350,50', 'kg')).toThrow('целых сомах');
  expect(formatQuantity(135, 'kg')).toBe('1,35 кг');
  expect(formatUnitPrice(350, 'kg').replace(/\s/g, ' ')).toBe('350 сом/кг');
  // What the till charges equals what the label promises.
  expect(135 * parseUnitPrice('350', 'kg')).toBe(47250);
});
