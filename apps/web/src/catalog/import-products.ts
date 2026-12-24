import {
  isMeasured,
  parseQuantity,
  parseUnitPrice,
  type Unit,
} from '../api/units';
import { parseSom } from '../api/money';

export type Cell = string | number | boolean | Date | null | undefined;
export type Field =
  | 'name'
  | 'salePrice'
  | 'unit'
  | 'barcode'
  | 'quantity'
  | 'unitCost'
  | 'category'
  | 'subcategory'
  | 'size'
  | 'color'
  | 'description';
export type Mapping = Partial<Record<Field, number>>;
export type ImportRow = {
  name: string;
  unit?: Unit;
  salePriceMinor: number;
  barcode?: string;
  size?: string;
  color?: string;
  category?: string;
  subcategory?: string;
  description?: string;
  quantity?: number;
  unitCostMinor?: number;
};
export type CheckedRow = { line: number; row?: ImportRow; error?: string };

export const FIELDS: { field: Field; label: string; aliases: string[] }[] = [
  {
    field: 'name',
    label: 'Название',
    aliases: ['наименование', 'товар', 'номенклатура', 'name', 'аталышы'],
  },
  {
    field: 'salePrice',
    label: 'Цена продажи',
    aliases: ['цена', 'розничная цена', 'розница', 'price', 'баасы'],
  },
  {
    field: 'unit',
    label: 'Единица',
    aliases: ['ед', 'ед.', 'ед. изм.', 'ед.изм.', 'единица измерения'],
  },
  {
    field: 'barcode',
    label: 'Штрихкод',
    aliases: ['штрих код', 'штрих-код', 'barcode', 'ean', 'ean13'],
  },
  {
    field: 'quantity',
    label: 'Количество',
    aliases: ['кол-во', 'кол во', 'остаток', 'остатки', 'quantity', 'саны'],
  },
  {
    field: 'unitCost',
    label: 'Закупочная цена',
    aliases: ['закупка', 'цена закупки', 'себестоимость', 'приход', 'cost'],
  },
  {
    field: 'category',
    label: 'Категория',
    aliases: ['группа', 'раздел', 'category'],
  },
  {
    field: 'subcategory',
    label: 'Подкатегория',
    aliases: ['подгруппа', 'subcategory'],
  },
  { field: 'size', label: 'Размер', aliases: ['size'] },
  { field: 'color', label: 'Цвет', aliases: ['color', 'цвет товара'] },
  {
    field: 'description',
    label: 'Описание',
    aliases: ['комментарий', 'description'],
  },
];
export const MAX_ROWS = 5000;
export const BATCH_SIZE = 50;

export const cellText = (cell: Cell) =>
  cell === null || cell === undefined ? '' : String(cell).trim();
const heading = (cell: Cell) =>
  cellText(cell)
    .toLocaleLowerCase('ru')
    .replace(/ё/g, 'е')
    // «Цена, сом» and «Остаток (шт)» name the same columns.
    .replace(/[,(].*$/, '')
    .replace(/[\s*:]+/g, ' ')
    .trim();

/** Finds the heading row and guesses which column holds which field. */
export function detectColumns(rows: Cell[][]): {
  headerRow: number;
  mapping: Mapping;
} {
  let best = { headerRow: 0, mapping: {} as Mapping };
  for (const [index, row] of rows.slice(0, 20).entries()) {
    const cells = row.map(heading);
    const mapping: Mapping = {};
    for (const { field, label, aliases } of FIELDS) {
      const names = [label.toLocaleLowerCase('ru'), ...aliases];
      const name = names.find((n) => cells.includes(n));
      if (name) mapping[field] = cells.indexOf(name);
    }
    if (Object.keys(mapping).length > Object.keys(best.mapping).length)
      best = { headerRow: index, mapping };
  }
  return best;
}

const UNIT_NAMES: Record<string, Unit> = {
  шт: 'piece',
  штука: 'piece',
  штук: 'piece',
  кг: 'kg',
  килограмм: 'kg',
  kg: 'kg',
  м: 'm',
  метр: 'm',
  л: 'l',
  литр: 'l',
};
function money(cell: Cell, unit: Unit): number {
  if (isMeasured(unit)) {
    const text =
      typeof cell === 'number'
        ? String(Math.round(cell * 100) / 100)
        : cellText(cell);
    return parseUnitPrice(
      text.replace(/(?:сом|kgs|с)\.?$/i, '').replace(/[\s\u00a0\u202f]/g, ''),
      unit,
    );
  }
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell) || cell < 0) throw new Error('bad price');
    // Excel keeps 19.9 as a binary fraction; round it to the nearest tyiyn.
    const minor = Math.round(cell * 100);
    if (!Number.isSafeInteger(minor)) throw new Error('bad price');
    return minor;
  }
  return parseSom(
    cellText(cell)
      .replace(/(?:сом|kgs|с)\.?$/i, '')
      .replace(/[\s\u00a0\u202f]/g, ''),
  );
}

export function checkRows(
  rows: Cell[][],
  headerRow: number,
  mapping: Mapping,
): CheckedRow[] {
  const seen = new Map<string, number>();
  const result: CheckedRow[] = [];
  for (let i = headerRow + 1; i < rows.length; i += 1) {
    const cells = rows[i];
    if (!cells.some((cell) => cellText(cell))) continue;
    const line = i + 1;
    const at = (field: Field): Cell =>
      mapping[field] === undefined ? undefined : cells[mapping[field]!];
    const text = (field: Field) => cellText(at(field));
    const fail = (error: string) => result.push({ line, error });

    const name = text('name');
    if (!name) {
      fail('Нет названия');
      continue;
    }
    if (name.length > 200) {
      fail('Название длиннее 200 символов');
      continue;
    }
    const unitText = text('unit').toLocaleLowerCase('ru').replace(/\.$/, '');
    const unit = unitText ? UNIT_NAMES[unitText] : 'piece';
    if (!unit) {
      fail('Единица должна быть шт, кг, м или л');
      continue;
    }
    const row: ImportRow = { name, salePriceMinor: 0 };
    if (isMeasured(unit)) row.unit = unit;
    const whole = isMeasured(unit) ? ' (целые сомы за единицу)' : '';
    try {
      if (!text('salePrice')) throw new Error('empty');
      row.salePriceMinor = money(at('salePrice'), unit);
    } catch {
      fail('Проверьте цену продажи' + whole);
      continue;
    }
    const barcode = text('barcode').replace(/\s/g, '');
    if (barcode) {
      if (
        barcode.length > 64 ||
        !/^[\x21-\x7E]+$/.test(barcode) ||
        /^\d+(?:[.,]\d+)?e\+\d+$/i.test(barcode)
      ) {
        fail('Штрихкод повреждён. Сделайте столбец в Excel текстовым');
        continue;
      }
      if (seen.has(barcode)) {
        fail(`Штрихкод уже есть в строке ${seen.get(barcode)}`);
        continue;
      }
      seen.set(barcode, line);
      row.barcode = barcode;
    }
    if (text('quantity')) {
      let quantity = -1;
      try {
        quantity = parseQuantity(
          text('quantity').replace(/[\s\u00a0\u202f]/g, ''),
          unit,
        );
      } catch {
        /* Reported below. */
      }
      if (quantity < 0 || quantity > 1e9) {
        fail(
          isMeasured(unit)
            ? 'Количество указывается с точностью до сотых'
            : 'Количество должно быть целым числом от 0',
        );
        continue;
      }
      if (quantity > 0) {
        try {
          if (!text('unitCost')) throw new Error('empty');
          row.unitCostMinor = money(at('unitCost'), unit);
        } catch {
          fail('Для количества нужна закупочная цена' + whole);
          continue;
        }
        row.quantity = quantity;
      }
    }
    let long = '';
    for (const field of ['category', 'subcategory', 'size', 'color'] as const) {
      const value = text(field);
      if (value.length > 80) long = field;
      if (value) row[field] = value;
    }
    if (text('description')) row.description = text('description');
    if (long || (row.description?.length ?? 0) > 2000) {
      fail('Слишком длинный текст в категории, размере, цвете или описании');
      continue;
    }
    if (row.subcategory && !row.category) {
      fail('Подкатегория указана без категории');
      continue;
    }
    result.push({ line, row });
  }
  return result;
}

export function parseCsv(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, '');
  const first = body.split(/\r?\n/, 1)[0];
  const count = (mark: string) => first.split(mark).length;
  const separator = [';', '\t', ','].reduce((a, b) =>
    count(b) > count(a) ? b : a,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < body.length; i += 1) {
    const char = body[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (body[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"' && !cell) quoted = true;
    else if (char === separator) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      rows.push([...row, cell.replace(/\r$/, '')]);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell || row.length) rows.push([...row, cell.replace(/\r$/, '')]);
  return rows;
}

/** Russian Excel saves CSV in windows-1251, other programs in UTF-8. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1251').decode(bytes);
  }
}

export async function readTable(file: File): Promise<Cell[][]> {
  if (/\.csv$/i.test(file.name))
    return parseCsv(decodeCsv(await file.arrayBuffer()));
  if (!/\.xlsx$/i.test(file.name))
    throw new Error('Выберите файл .xlsx или .csv. Старый .xls пересохраните.');
  const { default: readXlsxFile } = await import('read-excel-file');
  try {
    return (await readXlsxFile(file)) as unknown as Cell[][];
  } catch {
    throw new Error('Не удалось прочитать файл Excel.');
  }
}

export function templateCsv(): string {
  const example = [
    'Футболка белая',
    '850',
    'шт',
    '4700000000017',
    '10',
    '500',
    'Одежда',
    'Футболки',
    'M',
    'Белый',
    '',
  ];
  return (
    '\uFEFF' +
    [FIELDS.map((f) => f.label), example].map((r) => r.join(';')).join('\r\n') +
    '\r\n'
  );
}
