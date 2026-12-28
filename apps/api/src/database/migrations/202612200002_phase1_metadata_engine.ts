import type { Knex } from 'knex';

const META_SCHEMA = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // 1. _nc_meta.data_sources
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('data_sources'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('data_sources', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('alias', 255).notNullable().defaultTo('Primary PostgreSQL');
      t.string('type', 32).notNullable().defaultTo('pg');
      t.boolean('is_internal').notNullable().defaultTo(true);
      t.text('config_enc').nullable();
      t.string('status', 32).notNullable().defaultTo('connected');
      t.timestamp('last_synced_at', { useTz: true }).nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['base_id'], 'idx_data_sources_base_id');
    });
  }

  // 2. _nc_meta.tables
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('tables'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('tables', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('source_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.data_sources`)
        .onDelete('SET NULL');
      t.string('table_name', 128).notNullable();
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.string('display_field_id', 64).nullable();
      t.boolean('is_m2m_junction').notNullable().defaultTo(false);
      t.boolean('search_indexed').notNullable().defaultTo(true);
      t.double('order_index').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.unique(['base_id', 'table_name']);
      t.index(['base_id', 'order_index'], 'idx_tables_base_order');
    });
  }

  // 3. _nc_meta.fields
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('fields'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('fields', (t) => {
      t.string('id', 64).primary();
      t.string('table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('column_name', 128).notNullable();
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.string('uidt', 64).notNullable();
      t.string('dt', 64).notNullable().defaultTo('text');
      t.boolean('is_pk').notNullable().defaultTo(false);
      t.boolean('is_display_value').notNullable().defaultTo(false);
      t.boolean('is_unique').notNullable().defaultTo(false);
      t.boolean('is_computed').notNullable().defaultTo(false);
      t.boolean('is_system').notNullable().defaultTo(false);
      t.jsonb('default_value_json').nullable();
      t.jsonb('options_json').notNullable().defaultTo(JSON.stringify({}));
      t.double('order_index').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.unique(['table_id', 'column_name']);
      t.index(['table_id', 'order_index'], 'idx_fields_table_order');
    });
  }

  // 4. _nc_meta.relations
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('relations'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('relations', (t) => {
      t.string('id', 64).primary();
      t.string('source_table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('source_field_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.fields`)
        .onDelete('CASCADE');
      t.string('target_table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('target_field_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.fields`)
        .onDelete('SET NULL');
      t.string('relation_type', 16).notNullable(); // oo | hm | bt | mm
      t.string('junction_table_name', 128).nullable();
      t.string('fk_column_name', 128).nullable();
      t.string('on_delete', 32).notNullable().defaultTo('SET NULL');
      t.string('limit_view_id', 64).nullable();
      t.jsonb('limit_filter_json').nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['source_table_id'], 'idx_relations_source_table');
      t.index(['target_table_id'], 'idx_relations_target_table');
    });
  }

  // 5. _nc_meta.views
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('views'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('views', (t) => {
      t.string('id', 64).primary();
      t.string('table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('folder_id', 64).nullable();
      t.string('title', 255).notNullable();
      t.string('slug', 255).notNullable();
      t.string('type', 32).notNullable().defaultTo('grid');
      t.string('lock_type', 32).notNullable().defaultTo('collaborative');
      t.string('owner_user_id', 64).nullable();
      t.string('row_height', 16).notNullable().defaultTo('short');
      t.string('expanded_record_mode', 32).notNullable().defaultTo('fields');
      t.jsonb('meta_json').notNullable().defaultTo(JSON.stringify({}));
      t.double('order_index').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['table_id', 'order_index'], 'idx_views_table_order');
    });
  }

  // 6. _nc_meta.view_fields
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('view_fields'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('view_fields', (t) => {
      t.string('id', 64).primary();
      t.string('view_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.views`)
        .onDelete('CASCADE');
      t.string('field_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.fields`)
        .onDelete('CASCADE');
      t.boolean('show').notNullable().defaultTo(true);
      t.integer('width').notNullable().defaultTo(180);
      t.boolean('is_frozen').notNullable().defaultTo(false);
      t.double('order_index').notNullable().defaultTo(0);
      t.string('aggregation', 32).notNullable().defaultTo('none');
      t.jsonb('form_meta_json').notNullable().defaultTo(JSON.stringify({}));
      t.unique(['view_id', 'field_id']);
      t.index(['view_id', 'order_index'], 'idx_view_fields_order');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('view_fields');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('views');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('relations');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('fields');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('tables');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('data_sources');
}
