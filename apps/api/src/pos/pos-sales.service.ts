import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { IdempotencyService } from '../common/idempotency.service';
import { SalesService, SaleLine } from './sales.service';
import { ShiftsService } from './shifts.service';
import { formatQuantity, Unit } from '../common/units';
import { PaymentMethod } from './pos.types';
import { LoyaltyService } from './loyalty.service';
import { PosTerminalService } from './terminal.service';
@Injectable()
export class PosSalesService {
  constructor(
    private readonly ops: IdempotencyService,
    private readonly sales: SalesService,
    private readonly shifts: ShiftsService,
    private readonly loyalty: LoyaltyService,
    @Optional() private readonly terminal?: PosTerminalService,
  ) {}
  async sell(
    shopId: string,
    actorId: string,
    key: string,
    shiftId: string,
    method: PaymentMethod,
    lines: SaleLine[],
    rewards?: { token: string; redeemPoints: number },
  ) {
    const normalized = this.sales.normalize(lines);
    shiftId = shiftId.toLowerCase();
    return this.ops.execute(
      shopId,
      key,
      {
        kind: 'pos-sale',
        actorId,
        shiftId,
        method,
        lines: normalized,
        rewards,
      },
      (tx) =>
        this.postInTransaction(
          tx,
          shopId,
          actorId,
          shiftId,
          method,
          normalized,
          false,
          undefined,
          rewards,
        ),
    );
  }
  // agreedPrice is internal only: the caller holds the reserved order row lock.
  async postInTransaction(
    tx: EntityManager,
    shopId: string,
    actorId: string,
    shiftId: string,
    method: PaymentMethod,
    normalized: SaleLine[],
    agreedPrice = false,
    paidMinor?: number,
    rewards?: { token: string; redeemPoints: number },
  ) {
    await this.shifts.lockOpen(tx, shopId, shiftId, actorId);
    const [member] = await tx.query(
      'SELECT role FROM memberships WHERE shop_id=$1 AND user_id=$2',
      [shopId, actorId],
    );
    if (member?.role === 'cashier') {
      for (const line of normalized) {
        if (line.discountMinor && line.discountMinor > 0) {
          const [vRow] = await tx.query(
            'SELECT sale_price_minor FROM variants WHERE shop_id=$1 AND id=$2',
            [shopId, line.variantId],
          );
          const base = Number(vRow?.sale_price_minor || 0);
          if (line.discountMinor > Math.floor(base * 0.2)) {
            throw new ForbiddenException(
              'Cashier discount limit exceeded (max 20%)',
            );
          }
        }
      }
    }
    const sale = await this.sales.postInTransaction(
      tx,
      shopId,
      actorId,
      normalized,
      agreedPrice,
    );
    await tx.query(
      'INSERT INTO pos_sales(shop_id,document_id,shift_id) VALUES($1,$2,$3)',
      [shopId, sale.id, shiftId],
    );
    if (rewards && paidMinor !== undefined) {
      throw new ForbiddenException(
        'Bonuses cannot be combined with credit sales',
      );
    }
    const loyalty = rewards
      ? await this.loyalty.applyToSale(tx, {
          shopId,
          saleId: sale.id,
          token: rewards.token,
          redeemPoints: rewards.redeemPoints,
          totalMinor: sale.totalMinor,
        })
      : null;
    const payment = loyalty?.cashMinor ?? paidMinor ?? sale.totalMinor;
    if (
      !Number.isSafeInteger(payment) ||
      payment < 0 ||
      payment > sale.totalMinor
    )
      throw new ForbiddenException('Invalid immediate payment');
    if (payment > 0) {
      await tx.query(
        "INSERT INTO payment_records(id,shop_id,document_id,shift_id,actor_id,kind,method,amount_minor) VALUES($1,$2,$3,$4,$5,'sale',$6,$7)",
        [randomUUID(), shopId, sale.id, shiftId, actorId, method, payment],
      );
    }
    const shift = await this.shifts.lockOpen(tx, shopId, shiftId, actorId);
    if (this.terminal) {
      const [shopRow] = await tx.query('SELECT name FROM shops WHERE id=$1', [
        shopId,
      ]);
      const variantIds = normalized.map((l) => l.variantId);
      const variantRows: Array<{ id: string; name: string; unit: Unit }> =
        variantIds.length > 0
          ? await tx.query(
              'SELECT id, name, unit FROM variants WHERE shop_id=$1 AND id = ANY($2)',
              [shopId, variantIds],
            )
          : [];
      const byId = new Map(variantRows.map((v) => [v.id, v]));
      await this.terminal.enqueueSaleReceiptInTx(
        tx,
        shopId,
        sale.id,
        {
          shopName: shopRow?.name || 'Магазин',
          method,
          totalMinor: sale.totalMinor,
          createdAt: new Date().toISOString(),
          lines: normalized.map((l) => {
            const v = byId.get(l.variantId);
            const name = v?.name || 'Товар';
            // Installed printer apps know whole pieces only, so a measured
            // line is sent ready: its weight in the name and its sum as price.
            if (v && v.unit !== 'piece')
              return {
                variantId: l.variantId,
                name: `${name}, ${formatQuantity(l.quantity, v.unit)}`,
                quantity: 1,
                unitPriceMinor: l.quantity * l.expectedUnitPriceMinor,
                discountMinor: 0,
              };
            return {
              variantId: l.variantId,
              name,
              quantity: l.quantity,
              unitPriceMinor: l.expectedUnitPriceMinor,
              discountMinor: l.discountMinor ?? 0,
            };
          }),
        },
        shift.registerId,
      );
    }
    return { ...sale, shiftId, method, ...(loyalty ? { loyalty } : {}) };
  }
}
