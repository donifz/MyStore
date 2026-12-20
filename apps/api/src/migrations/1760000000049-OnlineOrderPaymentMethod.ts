import { MigrationInterface, QueryRunner } from 'typeorm';

// The payment option the buyer picked at storefront checkout. It is a
// preference shown to the shop; the actual payment is still recorded when the
// order is issued at the cash register. Older orders keep NULL.
export class OnlineOrderPaymentMethod1760000000049 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE online_orders
        ADD COLUMN IF NOT EXISTS payment_method text
        CONSTRAINT online_orders_payment_method_check
        CHECK (payment_method IN ('cash', 'qr', 'card'));
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(
      'ALTER TABLE online_orders DROP COLUMN IF EXISTS payment_method',
    );
  }
}
