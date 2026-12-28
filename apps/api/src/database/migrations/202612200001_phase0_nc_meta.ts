import type { Knex } from 'knex';

const META_SCHEMA = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // Ensure required extensions and metadata schema exist
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pg_trgm"');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "btree_gin"');
  await knex.raw(`CREATE SCHEMA IF NOT EXISTS "${META_SCHEMA}"`);

  // 1. _nc_meta.users
  const hasUsers = await knex.schema.withSchema(META_SCHEMA).hasTable('users');
  if (!hasUsers) {
    await knex.schema.withSchema(META_SCHEMA).createTable('users', (t) => {
      t.string('id', 64).primary();
      t.string('email', 255).notNullable().unique();
      t.text('password_hash').notNullable();
      t.string('display_name', 255).notNullable();
      t.text('avatar_url').nullable();
      t.string('locale', 10).notNullable().defaultTo('en');
      t.string('theme', 16).notNullable().defaultTo('system');
      t.text('totp_secret_enc').nullable();
      t.boolean('totp_enabled').notNullable().defaultTo(false);
      t.boolean('is_super_admin').notNullable().defaultTo(false);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });
  }

  // 2. _nc_meta.workspaces
  const hasWorkspaces = await knex.schema.withSchema(META_SCHEMA).hasTable('workspaces');
  if (!hasWorkspaces) {
    await knex.schema.withSchema(META_SCHEMA).createTable('workspaces', (t) => {
      t.string('id', 64).primary();
      t.string('title', 255).notNullable();
      t.string('slug', 255).notNullable().unique();
      t.text('logo_url').nullable();
      t.jsonb('settings_json').notNullable().defaultTo(JSON.stringify({}));
      t.string('created_by', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });
  }

  // 3. _nc_meta.workspace_members
  const hasMembers = await knex.schema.withSchema(META_SCHEMA).hasTable('workspace_members');
  if (!hasMembers) {
    await knex.schema.withSchema(META_SCHEMA).createTable('workspace_members', (t) => {
      t.string('id', 64).primary();
      t.string('workspace_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.workspaces`)
        .onDelete('CASCADE');
      t.string('user_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.string('role', 32).notNullable().defaultTo('owner');
      t.timestamp('joined_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.unique(['workspace_id', 'user_id']);
      t.index(['user_id'], 'idx_wm_user_id');
    });
  }

  // 4. _nc_meta.bases
  const hasBases = await knex.schema.withSchema(META_SCHEMA).hasTable('bases');
  if (!hasBases) {
    await knex.schema.withSchema(META_SCHEMA).createTable('bases', (t) => {
      t.string('id', 64).primary();
      t.string('workspace_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.workspaces`)
        .onDelete('CASCADE');
      t.string('title', 255).notNullable();
      t.string('slug', 255).notNullable();
      t.string('icon', 64).nullable().defaultTo('database');
      t.string('color', 32).nullable().defaultTo('#3366FF');
      t.boolean('is_private').notNullable().defaultTo(false);
      t.jsonb('data_display_json')
        .notNullable()
        .defaultTo(
          JSON.stringify({
            showM2M: false,
            showNullInCells: false,
            showNullInFilter: false,
          }),
        );
      t.jsonb('variables_json').notNullable().defaultTo(JSON.stringify({}));
      t.string('created_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('deleted_at', { useTz: true }).nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['workspace_id', 'deleted_at'], 'idx_bases_ws_deleted');
    });
  }

  // 5. _nc_meta.sidebar_sections
  const hasSections = await knex.schema.withSchema(META_SCHEMA).hasTable('sidebar_sections');
  if (!hasSections) {
    await knex.schema.withSchema(META_SCHEMA).createTable('sidebar_sections', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('parent_folder_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.sidebar_sections`)
        .onDelete('CASCADE');
      t.string('entity_type', 32).notNullable().defaultTo('folder');
      t.string('entity_id', 64).nullable();
      t.string('title', 255).notNullable();
      t.double('order_index').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['base_id', 'order_index'], 'idx_sidebar_sections_base_order');
    });
  }

  // 6. _nc_meta.api_tokens
  const hasTokens = await knex.schema.withSchema(META_SCHEMA).hasTable('api_tokens');
  if (!hasTokens) {
    await knex.schema.withSchema(META_SCHEMA).createTable('api_tokens', (t) => {
      t.string('id', 64).primary();
      t.string('workspace_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.workspaces`)
        .onDelete('CASCADE');
      t.string('base_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('user_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.string('name', 255).notNullable();
      t.string('token_hash', 128).notNullable().unique();
      t.string('token_prefix', 32).notNullable();
      t.jsonb('scopes_json').notNullable().defaultTo(JSON.stringify({ all: true }));
      t.timestamp('expires_at', { useTz: true }).nullable();
      t.timestamp('last_used_at', { useTz: true }).nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['workspace_id', 'base_id'], 'idx_api_tokens_ws_base');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('api_tokens');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('sidebar_sections');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('bases');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('workspace_members');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('workspaces');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('users');
}
