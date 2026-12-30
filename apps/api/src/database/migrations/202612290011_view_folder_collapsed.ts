import type { Knex } from 'knex';

const META_SCHEMA = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  if (await knex.schema.withSchema(META_SCHEMA).hasTable('view_folders')) {
    const hasCollapsed = await knex.schema
      .withSchema(META_SCHEMA)
      .hasColumn('view_folders', 'is_collapsed');
    if (!hasCollapsed) {
      await knex.schema.withSchema(META_SCHEMA).alterTable('view_folders', (t) => {
        t.boolean('is_collapsed').notNullable().defaultTo(false);
      });
    }
  }
}

export async function down(knex: Knex): Promise<void> {
  if (await knex.schema.withSchema(META_SCHEMA).hasTable('view_folders')) {
    const hasCollapsed = await knex.schema
      .withSchema(META_SCHEMA)
      .hasColumn('view_folders', 'is_collapsed');
    if (hasCollapsed) {
      await knex.schema.withSchema(META_SCHEMA).alterTable('view_folders', (t) => {
        t.dropColumn('is_collapsed');
      });
    }
  }
}
