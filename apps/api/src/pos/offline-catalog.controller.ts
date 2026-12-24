import {
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATABASE } from '../database';
import { AuthGuard, UserRequest } from '../auth/auth.guard';
import { ShopAccessService } from '../shops/shop-access.service';

/** What a till needs to go on selling offline. Purchase prices are left out. */
@Controller('shops/:shopId/pos/offline-catalog')
@UseGuards(AuthGuard)
export class OfflineCatalogController {
  constructor(
    @Inject(DATABASE) private readonly db: DataSource,
    private readonly access: ShopAccessService,
  ) {}
  @Get() async list(
    @Param('shopId', ParseUUIDPipe) shop: string,
    @Req() req: UserRequest,
  ) {
    await this.access.requireMembership(req.userId, shop, 'sell');
    const rows = await this.db.query(
      `SELECT v.id,v.name,v.barcode,v.short_barcode,v.sku,v.category,v.unit,v.sale_price_minor,
              COALESCE(b.physical-b.reserved,0) available
       FROM variants v LEFT JOIN stock_balances b ON b.shop_id=v.shop_id AND b.variant_id=v.id
       WHERE v.shop_id=$1 AND NOT v.archived ORDER BY v.name,v.id LIMIT 10000`,
      [shop],
    );
    return rows.map((r: any) => ({
      id: r.id,
      name: r.name,
      barcode: r.barcode,
      shortBarcode: r.short_barcode,
      sku: r.sku,
      category: r.category,
      unit: r.unit,
      salePriceMinor: Number(r.sale_price_minor),
      available: Number(r.available),
    }));
  }
}
