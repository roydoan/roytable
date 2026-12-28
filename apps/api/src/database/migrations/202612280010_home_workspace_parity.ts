import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasBaseLastOpened = await knex.schema.withSchema('_nc_meta').hasColumn('bases', 'last_opened_at');
  if (!hasBaseLastOpened) {
    await knex.schema.withSchema('_nc_meta').alterTable('bases', (t) => {
      t.timestamp('last_opened_at', { useTz: true }).nullable();
    });
  }

  const hasBaseStarred = await knex.schema.withSchema('_nc_meta').hasColumn('bases', 'is_starred');
  if (!hasBaseStarred) {
    await knex.schema.withSchema('_nc_meta').alterTable('bases', (t) => {
      t.boolean('is_starred').notNullable().defaultTo(false);
    });
  }

  const hasWsStarred = await knex.schema.withSchema('_nc_meta').hasColumn('workspaces', 'is_starred');
  if (!hasWsStarred) {
    await knex.schema.withSchema('_nc_meta').alterTable('workspaces', (t) => {
      t.boolean('is_starred').notNullable().defaultTo(false);
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  const hasBaseLastOpened = await knex.schema.withSchema('_nc_meta').hasColumn('bases', 'last_opened_at');
  if (hasBaseLastOpened) {
    await knex.schema.withSchema('_nc_meta').alterTable('bases', (t) => {
      t.dropColumn('last_opened_at');
    });
  }
  const hasBaseStarred = await knex.schema.withSchema('_nc_meta').hasColumn('bases', 'is_starred');
  if (hasBaseStarred) {
    await knex.schema.withSchema('_nc_meta').alterTable('bases', (t) => {
      t.dropColumn('is_starred');
    });
  }
  const hasWsStarred = await knex.schema.withSchema('_nc_meta').hasColumn('workspaces', 'is_starred');
  if (hasWsStarred) {
    await knex.schema.withSchema('_nc_meta').alterTable('workspaces', (t) => {
      t.dropColumn('is_starred');
    });
  }
}
