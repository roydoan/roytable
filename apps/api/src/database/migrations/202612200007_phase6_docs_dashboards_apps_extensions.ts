import type { Knex } from 'knex';

const META = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // 1. RoyTable Docs
  await knex.schema.withSchema(META).createTable('documents', (t) => {
    t.string('id', 40).primary();
    t.string('base_id', 40).notNullable().references('id').inTable(`${META}.bases`).onDelete('CASCADE');
    t.string('folder_id', 40).nullable();
    t.string('title', 255).notNullable().defaultTo('Untitled Document');
    t.string('slug', 160).notNullable();
    t.string('icon', 32).nullable();
    t.text('cover_url').nullable();
    t.string('font', 20).notNullable().defaultTo('default');
    t.boolean('full_width').notNullable().defaultTo(false);
    t.jsonb('content_json').notNullable().defaultTo(knex.raw(`'{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb`));
    t.text('content_html').nullable();
    t.string('share_slug', 120).nullable().unique();
    t.boolean('is_public').notNullable().defaultTo(false);
    t.string('updated_by', 40).nullable();
    t.timestamps(true, true);
    t.index(['base_id']);
  });

  await knex.schema.withSchema(META).createTable('document_revisions', (t) => {
    t.string('id', 40).primary();
    t.string('doc_id', 40).notNullable().references('id').inTable(`${META}.documents`).onDelete('CASCADE');
    t.integer('version_number').notNullable().defaultTo(1);
    t.string('title', 255).notNullable();
    t.jsonb('content_json').notNullable();
    t.text('content_html').nullable();
    t.string('actor_id', 40).nullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['doc_id', 'created_at']);
  });

  await knex.schema.withSchema(META).createTable('document_comments', (t) => {
    t.string('id', 40).primary();
    t.string('doc_id', 40).notNullable().references('id').inTable(`${META}.documents`).onDelete('CASCADE');
    t.string('parent_comment_id', 40).nullable();
    t.boolean('is_inline').notNullable().defaultTo(false);
    t.text('inline_quote').nullable();
    t.jsonb('inline_anchor_json').nullable();
    t.text('content_text').notNullable().defaultTo('');
    t.jsonb('content_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.boolean('is_resolved').notNullable().defaultTo(false);
    t.string('created_by', 40).nullable();
    t.timestamps(true, true);
    t.index(['doc_id', 'created_at']);
  });

  // 2. Dashboards & Widgets
  await knex.schema.withSchema(META).createTable('dashboards', (t) => {
    t.string('id', 40).primary();
    t.string('base_id', 40).notNullable().references('id').inTable(`${META}.bases`).onDelete('CASCADE');
    t.string('folder_id', 40).nullable();
    t.string('title', 255).notNullable().defaultTo('Untitled Dashboard');
    t.string('slug', 160).notNullable();
    t.jsonb('layout_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.string('share_slug', 120).nullable().unique();
    t.boolean('is_public').notNullable().defaultTo(false);
    t.string('created_by', 40).nullable();
    t.timestamps(true, true);
    t.index(['base_id']);
  });

  await knex.schema.withSchema(META).createTable('dashboard_widgets', (t) => {
    t.string('id', 40).primary();
    t.string('dashboard_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.dashboards`)
      .onDelete('CASCADE');
    t.string('type', 32).notNullable();
    t.string('title', 255).notNullable().defaultTo('Widget');
    t.text('description').nullable();
    t.jsonb('grid_pos_json').notNullable().defaultTo(knex.raw(`'{"x":0,"y":0,"w":4,"h":4}'::jsonb`));
    t.jsonb('data_config_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.jsonb('appearance_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.timestamps(true, true);
    t.index(['dashboard_id']);
  });

  // 3. Classic Apps (Interfaces)
  await knex.schema.withSchema(META).createTable('classic_apps', (t) => {
    t.string('id', 40).primary();
    t.string('workspace_id', 40).notNullable().references('id').inTable(`${META}.workspaces`).onDelete('CASCADE');
    t.string('base_id', 40).notNullable().references('id').inTable(`${META}.bases`).onDelete('CASCADE');
    t.string('title', 255).notNullable();
    t.string('slug', 160).notNullable();
    t.string('icon', 64).notNullable().defaultTo('layout-grid');
    t.string('color', 32).notNullable().defaultTo('#3366FF');
    t.string('style', 20).notNullable().defaultTo('bold');
    t.jsonb('draft_state_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.jsonb('published_state_json').nullable();
    t.timestamp('published_at', { useTz: true }).nullable();
    t.integer('version').notNullable().defaultTo(1);
    t.string('created_by', 40).nullable();
    t.timestamps(true, true);
    t.index(['base_id']);
    t.index(['workspace_id']);
  });

  await knex.schema.withSchema(META).createTable('classic_app_pages', (t) => {
    t.string('id', 40).primary();
    t.string('app_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.classic_apps`)
      .onDelete('CASCADE');
    t.string('parent_page_id', 40).nullable();
    t.string('title', 255).notNullable();
    t.string('layout', 40).notNullable().defaultTo('grid');
    t.string('source_table_id', 40).nullable();
    t.jsonb('config_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.boolean('is_hidden').notNullable().defaultTo(false);
    t.integer('order_index').notNullable().defaultTo(0);
    t.timestamps(true, true);
    t.index(['app_id', 'order_index']);
  });

  await knex.schema.withSchema(META).createTable('classic_app_collaborators', (t) => {
    t.string('id', 40).primary();
    t.string('app_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.classic_apps`)
      .onDelete('CASCADE');
    t.string('user_id', 40).notNullable().references('id').inTable(`${META}.users`).onDelete('CASCADE');
    t.string('role', 32).notNullable().defaultTo('viewer');
    t.boolean('app_only').notNullable().defaultTo(true);
    t.jsonb('allowed_page_ids_json').notNullable().defaultTo(knex.raw(`'[]'::jsonb`));
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.unique(['app_id', 'user_id']);
  });

  // 4. Extensions
  await knex.schema.withSchema(META).createTable('extensions', (t) => {
    t.string('id', 40).primary();
    t.string('base_id', 40).notNullable().references('id').inTable(`${META}.bases`).onDelete('CASCADE');
    t.string('extension_key', 80).notNullable();
    t.string('title', 255).notNullable();
    t.jsonb('config_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.boolean('is_installed').notNullable().defaultTo(true);
    t.string('created_by', 40).nullable();
    t.timestamps(true, true);
    t.unique(['base_id', 'extension_key']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(META).dropTableIfExists('extensions');
  await knex.schema.withSchema(META).dropTableIfExists('classic_app_collaborators');
  await knex.schema.withSchema(META).dropTableIfExists('classic_app_pages');
  await knex.schema.withSchema(META).dropTableIfExists('classic_apps');
  await knex.schema.withSchema(META).dropTableIfExists('dashboard_widgets');
  await knex.schema.withSchema(META).dropTableIfExists('dashboards');
  await knex.schema.withSchema(META).dropTableIfExists('document_comments');
  await knex.schema.withSchema(META).dropTableIfExists('document_revisions');
  await knex.schema.withSchema(META).dropTableIfExists('documents');
}
