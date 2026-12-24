import { expect, it } from 'vitest';
import {
  checkRows,
  decodeCsv,
  detectColumns,
  parseCsv,
  templateCsv,
} from './import-products';

it('finds headings below a title and reads Excel numbers', () => {
  const rows = [
    ['Прайс магазина', null],
    [],
    ['№', 'Наименование', 'Цена, сом', 'Остаток (шт)', 'Закупка', 'Штрих-код'],
    [1, 'Чашка', 19.9, 5, 8.15, 4700000000017],
    [2, 'Ложка', '1 250,50 сом', null, null, '0012'],
    [],
  ];
  const { headerRow, mapping } = detectColumns(rows);
  expect(headerRow).toBe(2);
  expect(checkRows(rows, headerRow, mapping)).toEqual([
    {
      line: 4,
      row: {
        name: 'Чашка',
        salePriceMinor: 1990,
        quantity: 5,
        unitCostMinor: 815,
        barcode: '4700000000017',
      },
    },
    {
      line: 5,
      row: { name: 'Ложка', salePriceMinor: 125050, barcode: '0012' },
    },
  ]);
});

it('explains every rejected row', () => {
  const rows = parseCsv(
    [
      'Название;Цена;Штрихкод;Количество;Закупка;Категория;Подкатегория',
      ';10;;;;;',
      'А;;;;;;',
      'Б;-5;;;;;',
      'В;10;4,7E+12;;;;',
      'Г;10;77;;;;',
      'Д;10;77;;;;',
      'Е;10;;1,5;5;;',
      'Ж;10;;3;;;',
      'З;10;;;;;Кружки',
    ].join('\n'),
  );
  const { headerRow, mapping } = detectColumns(rows);
  const checked = checkRows(rows, headerRow, mapping);
  expect(checked.filter((r) => r.row).map((r) => r.row!.name)).toEqual(['Г']);
  expect(checked.filter((r) => r.error).map((r) => r.line)).toEqual([
    2, 3, 4, 5, 7, 8, 9, 10,
  ]);
});

it('reads windows-1251 and quoted CSV cells', () => {
  const cp1251 = new Uint8Array([0xd6, 0xe5, 0xed, 0xe0]);
  expect(decodeCsv(cp1251.buffer)).toBe('Цена');
  expect(parseCsv('a,b\r\n"1, ""x""\ny",2\r\n')).toEqual([
    ['a', 'b'],
    ['1, "x"\ny', '2'],
  ]);
});

it('ships a template that imports without errors', () => {
  const rows = parseCsv(templateCsv());
  const { headerRow, mapping } = detectColumns(rows);
  expect(Object.keys(mapping)).toHaveLength(11);
  expect(checkRows(rows, headerRow, mapping)[0].row?.quantity).toBe(10);
});
