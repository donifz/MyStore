import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { DATABASE } from '../database';
import { IdempotencyService } from '../common/idempotency.service';
import { minor, safeMoney, MAX_MONEY } from '../common/money';
import { ShiftView, CashTransactionView } from './pos.types';
import { RegistersService } from './registers.service';
import { ShopTelegramService } from '../shops/shop-telegram.service';

export function signedMoney(n: bigint) {
  if (n > MAX_MONEY || n < -MAX_MONEY)
    throw new BadRequestException('Money outside safe range');
  return Number(n);
}
@Injectable()
export class ShiftsService {
  constructor(
    @Inject(DATABASE) private readonly db: DataSource,
    private readonly ops: IdempotencyService,
    private readonly shopTelegram: ShopTelegramService,
    private readonly registers: RegistersService,
  ) {}
  async view(tx: EntityManager, row: any): Promise<ShiftView> {
    const [sum] = await tx.query(
      "SELECT COALESCE(sum(CASE WHEN kind='sale' THEN amount_minor ELSE -amount_minor END),0) n FROM payment_records WHERE shop_id=$1 AND shift_id=$2 AND method='cash'",
      [row.shop_id, row.id],
    );
    const [totals] = await tx.query(
      "SELECT COALESCE(sum(amount_minor) FILTER(WHERE kind='sale' AND method='cash'),0) sc,COALESCE(sum(amount_minor) FILTER(WHERE kind='sale' AND method='card'),0) sd,COALESCE(sum(amount_minor) FILTER(WHERE kind='refund' AND method='cash'),0) rc,COALESCE(sum(amount_minor) FILTER(WHERE kind='refund' AND method='card'),0) rd FROM payment_records WHERE shop_id=$1 AND shift_id=$2",
      [row.shop_id, row.id],
    );
    const [repayments] = await tx.query(
      `SELECT COALESCE(sum(amount_minor) FILTER(WHERE method='cash'),0) AS cash,
       COALESCE(sum(amount_minor) FILTER(WHERE method='card'),0) AS card
       FROM credit_repayments WHERE shop_id=$1 AND shift_id=$2`,
      [row.shop_id, row.id],
    );
    const [cashTxs] = await tx.query(
      "SELECT COALESCE(sum(amount_minor) FILTER(WHERE type='in'),0) cin, COALESCE(sum(amount_minor) FILTER(WHERE type='out'),0) cout FROM cash_transactions WHERE shop_id=$1 AND shift_id=$2",
      [row.shop_id, row.id],
    );
    const [register] = await tx.query(
      'SELECT name FROM cash_registers WHERE shop_id=$1 AND id=$2',
      [row.shop_id, row.register_id],
    );
    const cin = BigInt(cashTxs?.cin || 0);
    const cout = BigInt(cashTxs?.cout || 0);
    const creditCash = BigInt(repayments?.cash || 0);
    const creditCard = BigInt(repayments?.card || 0);
    const expected = row.closed_at
      ? BigInt(row.expected_cash_minor)
      : BigInt(row.opening_cash_minor) +
        BigInt(sum.n) +
        creditCash +
        cin -
        cout;
    return {
      salesCashMinor: safeMoney(BigInt(totals.sc)),
      repaymentsCashMinor: safeMoney(creditCash),
      repaymentsCardMinor: safeMoney(creditCard),
      salesCardMinor: safeMoney(BigInt(totals.sd)),
      refundsCashMinor: safeMoney(BigInt(totals.rc)),
      refundsCardMinor: safeMoney(BigInt(totals.rd)),
      cashInMinor: safeMoney(cin),
      cashOutMinor: safeMoney(cout),
      id: row.id,
      shopId: row.shop_id,
      actorId: row.actor_id,
      registerId: row.register_id,
      registerName: register.name,
      status: row.closed_at ? 'closed' : 'open',
      openingCashMinor: Number(row.opening_cash_minor),
      expectedCashMinor: signedMoney(expected),
      actualCashMinor:
        row.actual_cash_minor === null ? null : Number(row.actual_cash_minor),
      discrepancyMinor: row.closed_at
        ? signedMoney(BigInt(row.actual_cash_minor) - expected)
        : null,
      comment: row.comment,
      openedAt: row.opened_at.toISOString(),
      closedAt: row.closed_at?.toISOString() ?? null,
    };
  }
  async lockOpen(
    tx: EntityManager,
    shopId: string,
    shiftId: string,
    actorId: string,
  ): Promise<ShiftView> {
    const [row] = await tx.query(
      'SELECT * FROM cash_shifts WHERE shop_id=$1 AND id=$2 FOR UPDATE',
      [shopId, shiftId],
    );
    if (!row) throw new NotFoundException('Shift not found');
    if (row.actor_id !== actorId)
      throw new ForbiddenException('Not your shift');
    if (row.closed_at) throw new ConflictException('Shift closed');
    return this.view(tx, row);
  }
  async open(
    shopId: string,
    actorId: string,
    key: string,
    openingCashMinor: number,
    registerId?: string,
  ) {
    const amount = safeMoney(minor(openingCashMinor));
    return this.ops.execute(
      shopId,
      key,
      {
        kind: 'shift-open',
        actorId,
        openingCashMinor: amount,
        ...(registerId ? { registerId: registerId.toLowerCase() } : {}),
      },
      async (tx) => {
        await tx.query('SELECT id FROM shops WHERE id=$1 FOR UPDATE', [shopId]);
        const [member] = await tx.query(
          'SELECT role FROM memberships WHERE shop_id=$1 AND user_id=$2',
          [shopId, actorId],
        );
        if (!member) throw new ForbiddenException();
        await this.registers.ensureFirst(tx, shopId);
        const [own] = await tx.query(
          'SELECT id FROM cash_shifts WHERE shop_id=$1 AND actor_id=$2 AND closed_at IS NULL',
          [shopId, actorId],
        );
        if (own) throw new ConflictException('Shift already open');
        const [register] = await tx.query(
          `SELECT r.id FROM cash_registers r
           WHERE r.shop_id=$1 AND r.active AND ($2::uuid IS NULL OR r.id=$2)
             AND NOT EXISTS(SELECT 1 FROM cash_shifts s WHERE s.register_id=r.id AND s.closed_at IS NULL)
           ORDER BY r.created_at,r.name LIMIT 1`,
          [shopId, registerId ?? null],
        );
        if (!register) throw new ConflictException('Register occupied');
        const [row] = await tx.query(
          'INSERT INTO cash_shifts(id,shop_id,register_id,actor_id,opening_cash_minor) VALUES($1,$2,$3,$4,$5) RETURNING *',
          [randomUUID(), shopId, register.id, actorId, amount],
        );
        return this.view(tx, row);
      },
    );
  }
  /** The owner's own open shift, otherwise the one opened first. */
  async active(shopId: string, actorId: string) {
    const [row] = await this.db.query(
      'SELECT * FROM cash_shifts WHERE shop_id=$1 AND closed_at IS NULL ORDER BY (actor_id=$2) DESC,opened_at LIMIT 1',
      [shopId, actorId],
    );
    return row ? this.view(this.db.manager, row) : null;
  }
  async current(shopId: string, actorId: string) {
    const [row] = await this.db.query(
      'SELECT * FROM cash_shifts WHERE shop_id=$1 AND actor_id=$2 AND closed_at IS NULL',
      [shopId, actorId],
    );
    if (row) return this.view(this.db.manager, row);
    const registers = (await this.registers.list(shopId)).filter(
      (r) => r.active,
    );
    return registers.every((r) => r.shift) ? { occupied: true } : null;
  }
  async latest(shopId: string, registerId?: string) {
    const [row] = await this.db.query(
      'SELECT * FROM cash_shifts WHERE shop_id=$1 AND ($2::uuid IS NULL OR register_id=$2) ORDER BY opened_at DESC LIMIT 1',
      [shopId, registerId ?? null],
    );
    return row ? this.view(this.db.manager, row) : null;
  }
  async get(shopId: string, id: string, actorId: string, owner: boolean) {
    const [row] = await this.db.query(
      'SELECT * FROM cash_shifts WHERE shop_id=$1 AND id=$2',
      [shopId, id],
    );
    if (!row) throw new NotFoundException();
    if (!owner && row.actor_id !== actorId) throw new ForbiddenException();
    return this.view(this.db.manager, row);
  }
  async close(
    shopId: string,
    id: string,
    actorId: string,
    owner: boolean,
    key: string,
    actualCashMinor?: number,
    comment?: string,
    expenseMinor?: number,
    expenses?: Array<{ reason: string; amountMinor: number }>,
  ) {
    // When no cash count is entered, close with the system-calculated balance.
    // Optional daily expenses are posted atomically before calculating it.
    const manualAmount =
      actualCashMinor === undefined ? null : safeMoney(minor(actualCashMinor));
    const items =
      expenses && expenses.length > 0
        ? expenses
            .map((it) => ({
              reason: it.reason.trim(),
              amountMinor: safeMoney(minor(it.amountMinor)),
            }))
            .filter((it) => it.amountMinor > 0 && it.reason.length > 0)
        : expenseMinor !== undefined && safeMoney(minor(expenseMinor)) > 0
          ? [
              {
                reason: 'Расход за смену при закрытии',
                amountMinor: safeMoney(minor(expenseMinor)),
              },
            ]
          : [];
    const totalExpense = items.reduce((sum, it) => sum + it.amountMinor, 0);
    const note = comment?.trim() || null;
    const result = await this.ops.execute(
      shopId,
      key,
      {
        kind: 'shift-close',
        actorId,
        shiftId: id.toLowerCase(),
        actualCashMinor: manualAmount,
        expenseMinor: totalExpense,
        expenses: items,
        comment: note,
      },
      async (tx) => {
        const [row] = await tx.query(
          'SELECT * FROM cash_shifts WHERE shop_id=$1 AND id=$2 FOR UPDATE',
          [shopId, id],
        );
        if (!row) throw new NotFoundException();
        if (!owner && row.actor_id !== actorId)
          throw new ForbiddenException('Not your shift');
        if (row.closed_at) throw new ConflictException('Shift closed');

        const before = await this.view(tx, row);
        if (totalExpense > 0) {
          if (BigInt(totalExpense) > BigInt(before.expectedCashMinor))
            throw new BadRequestException(
              'Расход превышает ожидаемые наличные в кассе',
            );
          for (const it of items) {
            await tx.query(
              `INSERT INTO cash_transactions
               (id,shop_id,shift_id,actor_id,type,amount_minor,reason)
               VALUES($1,$2,$3,$4,'out',$5,$6)`,
              [randomUUID(), shopId, id, actorId, it.amountMinor, it.reason],
            );
          }
        }

        const view = totalExpense > 0 ? await this.view(tx, row) : before;
        // A negative expected cash balance cannot be represented as an
        // actual cash count. Preserve it as an audit discrepancy instead.
        const amount = manualAmount ?? Math.max(0, view.expectedCashMinor);
        if (
          manualAmount !== null &&
          (amount !== view.expectedCashMinor || row.actor_id !== actorId) &&
          !note
        )
          throw new BadRequestException('Comment required');
        signedMoney(BigInt(amount) - BigInt(view.expectedCashMinor));
        await tx.query(
          'UPDATE cash_shifts SET actual_cash_minor=$3,expected_cash_minor=$4,comment=$5,closed_at=now() WHERE shop_id=$1 AND id=$2 RETURNING *',
          [shopId, id, amount, view.expectedCashMinor, note],
        );
        const [closed] = await tx.query(
          'SELECT * FROM cash_shifts WHERE shop_id=$1 AND id=$2',
          [shopId, id],
        );
        return this.view(tx, closed);
      },
    );
    try {
      await this.shopTelegram.sendShiftCloseSummary(shopId, id);
    } catch (err) {
      console.warn('[shop-telegram] shift close notification failed:', err);
    }
    return result;
  }
  async cashIn(
    shopId: string,
    shiftId: string,
    actorId: string,
    key: string,
    amountMinor: number,
    reason: string,
  ): Promise<CashTransactionView> {
    const amount = safeMoney(minor(amountMinor));
    const trimmedReason = reason?.trim();
    if (!trimmedReason) throw new BadRequestException('Reason required');
    shiftId = shiftId.toLowerCase();
    return this.ops.execute(
      shopId,
      key,
      {
        kind: 'cash-in',
        actorId,
        shiftId,
        amountMinor: amount,
        reason: trimmedReason,
      },
      async (tx) => {
        await this.lockOpen(tx, shopId, shiftId, actorId);
        const id = randomUUID();
        const [row] = await tx.query(
          'INSERT INTO cash_transactions(id,shop_id,shift_id,actor_id,type,amount_minor,reason) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
          [id, shopId, shiftId, actorId, 'in', amount, trimmedReason],
        );
        return {
          id: row.id,
          shopId: row.shop_id,
          shiftId: row.shift_id,
          actorId: row.actor_id,
          type: row.type,
          amountMinor: Number(row.amount_minor),
          reason: row.reason,
          createdAt: row.created_at.toISOString(),
        };
      },
    );
  }
  async cashOut(
    shopId: string,
    shiftId: string,
    actorId: string,
    key: string,
    amountMinor: number,
    reason: string,
  ): Promise<CashTransactionView> {
    const amount = safeMoney(minor(amountMinor));
    const trimmedReason = reason?.trim();
    if (!trimmedReason) throw new BadRequestException('Reason required');
    shiftId = shiftId.toLowerCase();
    return this.ops.execute(
      shopId,
      key,
      {
        kind: 'cash-out',
        actorId,
        shiftId,
        amountMinor: amount,
        reason: trimmedReason,
      },
      async (tx) => {
        const [shiftRow] = await tx.query(
          'SELECT * FROM cash_shifts WHERE shop_id=$1 AND id=$2 FOR UPDATE',
          [shopId, shiftId],
        );
        if (!shiftRow) throw new NotFoundException('Shift not found');
        if (shiftRow.actor_id !== actorId)
          throw new ForbiddenException('Not your shift');
        if (shiftRow.closed_at) throw new ConflictException('Shift closed');
        const currentView = await this.view(tx, shiftRow);
        if (BigInt(amount) > BigInt(currentView.expectedCashMinor)) {
          throw new BadRequestException(
            'Withdrawal amount exceeds cash in register',
          );
        }
        const id = randomUUID();
        const [row] = await tx.query(
          'INSERT INTO cash_transactions(id,shop_id,shift_id,actor_id,type,amount_minor,reason) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
          [id, shopId, shiftId, actorId, 'out', amount, trimmedReason],
        );
        return {
          id: row.id,
          shopId: row.shop_id,
          shiftId: row.shift_id,
          actorId: row.actor_id,
          type: row.type,
          amountMinor: Number(row.amount_minor),
          reason: row.reason,
          createdAt: row.created_at.toISOString(),
        };
      },
    );
  }
  async listTransactions(
    shopId: string,
    shiftId: string,
    actorId: string,
    privileged: boolean,
  ): Promise<CashTransactionView[]> {
    const [shift] = await this.db.query(
      'SELECT * FROM cash_shifts WHERE shop_id=$1 AND id=$2',
      [shopId, shiftId],
    );
    if (!shift) throw new NotFoundException('Shift not found');
    if (!privileged && shift.actor_id !== actorId) {
      throw new ForbiddenException();
    }
    const rows = await this.db.query(
      'SELECT * FROM cash_transactions WHERE shop_id=$1 AND shift_id=$2 ORDER BY created_at ASC',
      [shopId, shiftId],
    );
    return rows.map((row: any) => ({
      id: row.id,
      shopId: row.shop_id,
      shiftId: row.shift_id,
      actorId: row.actor_id,
      type: row.type,
      amountMinor: Number(row.amount_minor),
      reason: row.reason,
      createdAt: row.created_at.toISOString(),
    }));
  }
}
