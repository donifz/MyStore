import { BadRequestException, Injectable } from '@nestjs/common';
import { IdempotencyService } from '../common/idempotency.service';
import { Unit } from '../common/units';
import { ReceivingService } from '../inventory/receiving.service';
import { CategoriesService } from './categories.service';
import { VariantsService } from './variants.service';

export type ImportRow = {
  name: string;
  salePriceMinor: number;
  barcode?: string;
  unit?: Unit;
  size?: string;
  color?: string;
  category?: string;
  subcategory?: string;
  description?: string;
  quantity?: number;
  unitCostMinor?: number;
};
export type ImportResult = {
  created: number;
  received: number;
  /** Zero-based positions of rows left out because the product already exists. */
  skipped: { row: number; reason: 'barcode' | 'name' }[];
};
const text = (value?: string) => value?.trim() ?? '';
const nameKey = (row: { name: string; size?: string; color?: string }) =>
  [row.name, row.size, row.color]
    .map((part) => text(part).toLocaleLowerCase('ru'))
    .join('\u0000');

@Injectable()
export class ImportService {
  constructor(
    private readonly ops: IdempotencyService,
    private readonly variants: VariantsService,
    private readonly receiving: ReceivingService,
    private readonly categories: CategoriesService,
  ) {}

  /** One call is one batch: every new product and its opening stock, or nothing. */
  async import(
    shop: string,
    actor: string,
    key: string,
    rows: ImportRow[],
  ): Promise<ImportResult> {
    for (const row of rows) {
      if (row.quantity && row.unitCostMinor === undefined)
        throw new BadRequestException('Unit cost required with quantity');
      if (text(row.subcategory) && !text(row.category))
        throw new BadRequestException('Category required with subcategory');
    }
    return this.ops.execute(
      shop,
      key,
      { kind: 'import', actor, rows },
      async (tx) => {
        // Two imports at once must see each other's products.
        await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
          `import:${shop.toLowerCase()}`,
        ]);
        const resolved = await this.categories.ensurePaths(shop, rows);
        const existing = await tx.query(
          'SELECT name,size,color,barcode,short_barcode,archived FROM variants WHERE shop_id=$1',
          [shop],
        );
        const barcodes = new Set<string>();
        const names = new Set<string>();
        for (const v of existing) {
          barcodes.add(v.barcode).add(v.short_barcode);
          if (!v.archived) names.add(nameKey(v));
        }
        const skipped: ImportResult['skipped'] = [];
        const stock: {
          variantId: string;
          quantity: number;
          unitCostMinor: number;
        }[] = [];
        let created = 0;
        for (const [index, row] of rows.entries()) {
          const barcode = text(row.barcode);
          if (barcode && barcodes.has(barcode)) {
            skipped.push({ row: index, reason: 'barcode' });
            continue;
          }
          if (!barcode && names.has(nameKey(row))) {
            skipped.push({ row: index, reason: 'name' });
            continue;
          }
          const variant = await this.variants.createResolved(
            tx,
            shop,
            {
              name: row.name,
              salePriceMinor: row.salePriceMinor,
              ...(barcode ? { barcode } : {}),
              unit: row.unit,
              size: row.size,
              color: row.color,
              description: row.description,
              ...resolved[index],
            },
            actor,
          );
          created += 1;
          barcodes.add(variant.barcode).add(variant.shortBarcode);
          names.add(nameKey(row));
          if (row.quantity)
            stock.push({
              variantId: variant.id,
              quantity: row.quantity,
              unitCostMinor: row.unitCostMinor!,
            });
        }
        if (stock.length)
          await this.receiving.postInTransaction(
            tx,
            shop,
            actor,
            stock.sort((a, b) => a.variantId.localeCompare(b.variantId)),
          );
        return { created, received: stock.length, skipped };
      },
    );
  }
}
