import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE _nc_meta.table_date_dependencies
    ADD COLUMN IF NOT EXISTS holiday_dates jsonb NOT NULL DEFAULT '[]'::jsonb
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE _nc_meta.table_date_dependencies
    DROP COLUMN IF EXISTS holiday_dates
  `);
}
