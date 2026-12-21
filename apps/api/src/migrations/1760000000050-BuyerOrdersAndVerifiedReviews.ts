import { MigrationInterface, QueryRunner } from 'typeorm';

// Orders placed by a signed-in buyer (or claimed with the secret checkout key)
// belong to the account, so they are visible on every device.
export class BuyerOrdersAndVerifiedReviews1760000000050 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE online_orders
        ADD COLUMN buyer_account_id uuid REFERENCES buyer_accounts(id) ON DELETE SET NULL;
      CREATE INDEX online_orders_buyer_idx
        ON online_orders(buyer_account_id, created_at DESC)
        WHERE buyer_account_id IS NOT NULL;
      ALTER TABLE storefront_reviews
        ADD COLUMN verified_purchase boolean NOT NULL DEFAULT false;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE storefront_reviews DROP COLUMN verified_purchase;
      DROP INDEX online_orders_buyer_idx;
      ALTER TABLE online_orders DROP COLUMN buyer_account_id;
    `);
  }
}
