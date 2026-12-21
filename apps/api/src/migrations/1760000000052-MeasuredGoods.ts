import { MigrationInterface, QueryRunner } from 'typeorm';

// See common/units.ts. Online checkout sells whole pieces only for now, so the
// database keeps measured goods off the public storefront.
export class MeasuredGoods1760000000052 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE variants
        ADD COLUMN unit varchar(8) NOT NULL DEFAULT 'piece'
          CHECK (unit IN ('piece','kg','m','l')),
        ADD CONSTRAINT variants_measured_not_public
          CHECK (unit = 'piece' OR NOT published);
      -- Existing documents were counted in the original unit.
      CREATE FUNCTION deny_variant_unit_change() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'variant unit is immutable';
      END $$;
      CREATE TRIGGER variants_unit_immutable BEFORE UPDATE OF unit ON variants
        FOR EACH ROW WHEN (OLD.unit IS DISTINCT FROM NEW.unit)
        EXECUTE FUNCTION deny_variant_unit_change();
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP TRIGGER variants_unit_immutable ON variants;
      DROP FUNCTION deny_variant_unit_change();
      ALTER TABLE variants
        DROP CONSTRAINT variants_measured_not_public,
        DROP COLUMN unit;
    `);
  }
}
