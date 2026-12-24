import { MigrationInterface, QueryRunner } from 'typeorm';

// A shop may run several cash registers. One register still has at most one
// open shift (one_open_shift), and an employee works on one register at a time.
export class MultipleRegisters1760000000051 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE cash_registers DROP CONSTRAINT cash_registers_shop_id_key;
      ALTER TABLE cash_registers
        ADD COLUMN name varchar(60) NOT NULL DEFAULT 'Касса 1'
          CHECK (length(trim(name)) > 0),
        ADD COLUMN active boolean NOT NULL DEFAULT true,
        ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
      ALTER TABLE cash_registers ALTER COLUMN name DROP DEFAULT;
      CREATE UNIQUE INDEX cash_registers_name_idx
        ON cash_registers(shop_id, lower(name));
      CREATE UNIQUE INDEX one_open_shift_per_actor
        ON cash_shifts(shop_id, actor_id) WHERE closed_at IS NULL;
      ALTER TABLE pos_terminal_jobs ADD COLUMN register_id uuid;
    `);
  }

  // Fails when a shop already has several registers: their history is kept.
  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE cash_registers
        ADD CONSTRAINT cash_registers_shop_id_key UNIQUE (shop_id);
      ALTER TABLE pos_terminal_jobs DROP COLUMN register_id;
      DROP INDEX one_open_shift_per_actor;
      DROP INDEX cash_registers_name_idx;
      ALTER TABLE cash_registers
        DROP COLUMN created_at, DROP COLUMN active, DROP COLUMN name;
    `);
  }
}
