import type { Knex } from 'knex';

const META_SCHEMA = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // 1. _nc_meta.view_folders (View Folders inside a Table)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('view_folders'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('view_folders', (t) => {
      t.string('id', 64).primary();
      t.string('table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('title', 255).notNullable();
      t.double('order_index').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['table_id', 'order_index'], 'idx_view_folders_table');
    });
  }

  // 2. _nc_meta.shared_views (Public View Sharing: custom slug, password protection, iframe embed)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('shared_views'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('shared_views', (t) => {
      t.string('id', 64).primary();
      t.string('view_id', 64)
        .notNullable()
        .unique()
        .references('id')
        .inTable(`${META_SCHEMA}.views`)
        .onDelete('CASCADE');
      t.string('custom_slug', 128).nullable().unique();
      t.string('uuid', 64).notNullable().unique();
      t.text('password_hash').nullable();
      t.boolean('allow_export').notNullable().defaultTo(true);
      t.boolean('is_active').notNullable().defaultTo(true);
      t.jsonb('meta_json').notNullable().defaultTo(JSON.stringify({}));
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });
  }

  // 3. _nc_meta.shared_bases (Public Base Sharing: custom slug, password protection, iframe embed)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('shared_bases'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('shared_bases', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .unique()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('custom_slug', 128).nullable().unique();
      t.string('uuid', 64).notNullable().unique();
      t.text('password_hash').nullable();
      t.boolean('is_active').notNullable().defaultTo(true);
      t.jsonb('meta_json').notNullable().defaultTo(JSON.stringify({}));
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });
  }

  // 4. _nc_meta.bookmarks
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('bookmarks'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('bookmarks', (t) => {
      t.string('id', 64).primary();
      t.string('user_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.string('workspace_id', 64).nullable();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('entity_type', 24).notNullable(); // 'table' | 'view' | 'base'
      t.string('entity_id', 64).notNullable();
      t.string('title', 255).notNullable();
      t.double('order_index').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.unique(['user_id', 'entity_type', 'entity_id']);
      t.index(['user_id', 'base_id'], 'idx_bookmarks_user_base');
    });
  }

  // 5. _nc_meta.record_templates
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('record_templates'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('record_templates', (t) => {
      t.string('id', 64).primary();
      t.string('table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.jsonb('values_json').notNullable().defaultTo(JSON.stringify({}));
      t.string('created_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['table_id'], 'idx_record_templates_table');
    });
  }

  // 6. _nc_meta.table_date_dependencies (Gantt Date Dependencies configuration)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('table_date_dependencies'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('table_date_dependencies', (t) => {
      t.string('id', 64).primary();
      t.string('table_id', 64)
        .notNullable()
        .unique()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('start_date_field_id', 64).nullable();
      t.string('end_date_field_id', 64).nullable();
      t.string('duration_field_id', 64).nullable();
      t.string('predecessor_field_id', 64).nullable();
      t.string('milestone_field_id', 64).nullable();
      t.string('dependency_type', 8).notNullable().defaultTo('FS'); // FS | SS | FF | SF
      t.boolean('skip_weekends').notNullable().defaultTo(false);
      t.boolean('is_enabled').notNullable().defaultTo(true);
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });
  }

  // 7. _nc_meta.task_dependencies (Predecessor -> Successor links for Gantt auto-cascade)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('task_dependencies'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('task_dependencies', (t) => {
      t.string('id', 64).primary();
      t.string('table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('predecessor_row_id', 64).notNullable();
      t.string('successor_row_id', 64).notNullable();
      t.string('type', 8).notNullable().defaultTo('FS'); // FS | SS | FF | SF
      t.integer('lag_days').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.unique(['table_id', 'predecessor_row_id', 'successor_row_id']);
      t.index(['table_id'], 'idx_task_deps_table');
    });
  }

  // 8. _nc_meta.form_email_logs (Email response hook delivery log)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('form_email_logs'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('form_email_logs', (t) => {
      t.string('id', 64).primary();
      t.string('view_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.views`)
        .onDelete('CASCADE');
      t.string('row_id', 64).nullable();
      t.string('to_email', 255).notNullable();
      t.string('subject', 512).notNullable();
      t.jsonb('payload_json').notNullable().defaultTo(JSON.stringify({}));
      t.string('status', 32).notNullable().defaultTo('queued');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['view_id', 'created_at'], 'idx_form_email_logs_view');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('form_email_logs');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('task_dependencies');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('table_date_dependencies');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('record_templates');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('bookmarks');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('shared_bases');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('shared_views');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('view_folders');
}
