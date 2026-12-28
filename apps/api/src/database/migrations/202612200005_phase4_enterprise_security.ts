import type { Knex } from 'knex';

const META_SCHEMA = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // 1. _nc_meta.teams (Teams & Teams Hierarchy via parent_team_id)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('teams'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('teams', (t) => {
      t.string('id', 64).primary();
      t.string('workspace_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.workspaces`)
        .onDelete('CASCADE');
      t.string('parent_team_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.teams`)
        .onDelete('SET NULL');
      t.string('name', 255).notNullable();
      t.text('description').nullable();
      t.string('default_role', 32).notNullable().defaultTo('editor');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['workspace_id'], 'idx_teams_workspace');
      t.index(['parent_team_id'], 'idx_teams_parent');
    });
  }

  // 2. _nc_meta.team_members
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('team_members'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('team_members', (t) => {
      t.string('id', 64).primary();
      t.string('team_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.teams`)
        .onDelete('CASCADE');
      t.string('user_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.string('role', 32).notNullable().defaultTo('member');
      t.timestamp('joined_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.unique(['team_id', 'user_id']);
      t.index(['user_id'], 'idx_team_members_user');
    });
  }

  // 3. _nc_meta.base_members (Private Projects allow-list & base role overrides)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('base_members'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('base_members', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('user_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.string('team_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.teams`)
        .onDelete('CASCADE');
      t.string('role', 32).notNullable().defaultTo('editor');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['base_id'], 'idx_base_members_base');
      t.index(['user_id'], 'idx_base_members_user');
      t.index(['team_id'], 'idx_base_members_team');
    });
  }

  // 4. _nc_meta.permissions (Granular Table / Field / View / Dashboard / Doc ACL)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('permissions'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('permissions', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('subject_type', 16).notNullable(); // 'role' | 'user' | 'team'
      t.string('subject_id', 64).notNullable();
      t.string('resource_type', 24).notNullable(); // 'table' | 'field' | 'view' | 'dashboard' | 'document'
      t.string('resource_id', 64).notNullable();
      t.boolean('can_view').notNullable().defaultTo(true);
      t.boolean('can_create').notNullable().defaultTo(false);
      t.boolean('can_edit').notNullable().defaultTo(false);
      t.boolean('can_delete').notNullable().defaultTo(false);
      t.boolean('can_export').notNullable().defaultTo(false);
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.unique(
        ['base_id', 'subject_type', 'subject_id', 'resource_type', 'resource_id'],
        { indexName: 'uq_permissions_subject_resource' },
      );
      t.index(['base_id', 'resource_type', 'resource_id'], 'idx_permissions_resource');
    });
  }

  // 5. _nc_meta.rls_policies (Row-Level Security with $currentUser & $currentUserTeams)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('rls_policies'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('rls_policies', (t) => {
      t.string('id', 64).primary();
      t.string('table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('name', 255).notNullable().defaultTo('RLS Policy');
      t.string('subject_type', 16).notNullable().defaultTo('role'); // 'role' | 'user' | 'team'
      t.string('subject_id', 64).notNullable();
      t.string('action', 16).notNullable().defaultTo('read'); // 'read' | 'update' | 'delete'
      t.jsonb('filter_tree_json').notNullable().defaultTo(JSON.stringify({ logicalOp: 'and', rules: [] }));
      t.boolean('is_enabled').notNullable().defaultTo(true);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['table_id', 'action', 'is_enabled'], 'idx_rls_table_action');
    });
  }

  // 6. _nc_meta.audit_logs (Workspace & Instance Audit Logs)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('audit_logs'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('audit_logs', (t) => {
      t.string('id', 64).primary();
      t.string('workspace_id', 64).nullable();
      t.string('base_id', 64).nullable();
      t.string('actor_id', 64).nullable();
      t.string('actor_email', 255).nullable();
      t.string('category', 32).notNullable();
      t.string('action', 128).notNullable();
      t.string('resource_type', 48).nullable();
      t.string('resource_id', 64).nullable();
      t.jsonb('metadata_json').notNullable().defaultTo(JSON.stringify({}));
      t.string('ip_address', 64).nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['workspace_id', 'created_at'], 'idx_audit_ws_created');
      t.index(['category', 'created_at'], 'idx_audit_category_created');
    });
  }

  // 7. _nc_meta.snapshots (Point-in-time Base Backup & Restore)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('snapshots'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('snapshots', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.text('storage_key').nullable();
      t.jsonb('schema_json').notNullable().defaultTo(JSON.stringify({}));
      t.bigInteger('size_bytes').notNullable().defaultTo(0);
      t.string('created_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['base_id', 'created_at'], 'idx_snapshots_base');
    });
  }

  // 8. _nc_meta.trash_items (Project Trash with Restore & Permanent Purge)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('trash_items'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('trash_items', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('entity_type', 24).notNullable(); // 'table' | 'view' | 'record' | 'document' | 'workflow'
      t.string('entity_id', 64).notNullable();
      t.string('table_id', 64).nullable();
      t.string('title', 255).notNullable();
      t.jsonb('payload_json').notNullable().defaultTo(JSON.stringify({}));
      t.string('deleted_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('deleted_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('expires_at', { useTz: true }).nullable();
      t.index(['base_id', 'deleted_at'], 'idx_trash_base_deleted');
    });
  }

  // 9. Add external_schema column to _nc_meta.tables for External DB Connector (M4.4)
  const hasExternalSchema = await knex.schema
    .withSchema(META_SCHEMA)
    .hasColumn('tables', 'external_schema');
  if (!hasExternalSchema) {
    await knex.schema.withSchema(META_SCHEMA).alterTable('tables', (t) => {
      t.string('external_schema', 128).nullable();
      t.string('pk_column_name', 128).notNullable().defaultTo('id');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  const hasExternalSchema = await knex.schema
    .withSchema(META_SCHEMA)
    .hasColumn('tables', 'external_schema');
  if (hasExternalSchema) {
    await knex.schema.withSchema(META_SCHEMA).alterTable('tables', (t) => {
      t.dropColumn('external_schema');
      t.dropColumn('pk_column_name');
    });
  }
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('trash_items');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('snapshots');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('audit_logs');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('rls_policies');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('permissions');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('base_members');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('team_members');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('teams');
}
