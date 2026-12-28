import type { Knex } from 'knex';

const META_SCHEMA = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // 1. _nc_meta.view_filters
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('view_filters'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('view_filters', (t) => {
      t.string('id', 64).primary();
      t.string('view_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.views`)
        .onDelete('CASCADE');
      t.string('parent_group_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.view_filters`)
        .onDelete('CASCADE');
      t.string('logical_op', 8).notNullable().defaultTo('and'); // 'and' | 'or'
      t.boolean('is_group').notNullable().defaultTo(false);
      t.string('field_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.fields`)
        .onDelete('CASCADE');
      t.string('comparison_op', 32).nullable();
      t.jsonb('value_json').nullable();
      t.boolean('is_pinned').notNullable().defaultTo(false);
      t.boolean('is_enabled').notNullable().defaultTo(true);
      t.double('order_index').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['view_id', 'order_index'], 'idx_view_filters_view');
    });
  }

  // 2. _nc_meta.view_sorts
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('view_sorts'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('view_sorts', (t) => {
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
      t.string('direction', 8).notNullable().defaultTo('asc');
      t.double('order_index').notNullable().defaultTo(0);
      t.index(['view_id', 'order_index'], 'idx_view_sorts_view');
    });
  }

  // 3. _nc_meta.view_groups (max 5 nested levels + Group Toggle checkbox)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('view_groups'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('view_groups', (t) => {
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
      t.string('direction', 8).notNullable().defaultTo('asc');
      t.boolean('is_enabled').notNullable().defaultTo(true);
      t.double('order_index').notNullable().defaultTo(0);
      t.index(['view_id', 'order_index'], 'idx_view_groups_view');
    });
  }

  // 4. _nc_meta.view_color_rules (Row & Cell Colouring unlocked)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('view_color_rules'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('view_color_rules', (t) => {
      t.string('id', 64).primary();
      t.string('view_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.views`)
        .onDelete('CASCADE');
      t.string('scope', 16).notNullable().defaultTo('row'); // 'row' | 'cell'
      t.string('target_field_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.fields`)
        .onDelete('SET NULL');
      t.string('color_hex', 64).notNullable().defaultTo('rgb(215,242,255)');
      t.jsonb('condition_json').notNullable().defaultTo(JSON.stringify({}));
      t.double('order_index').notNullable().defaultTo(0);
      t.index(['view_id', 'order_index'], 'idx_view_color_rules_view');
    });
  }

  // 5. _nc_meta.comments (Replies, field-level comments, image annotations, TipTap JSON)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('comments'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('comments', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('entity_type', 24).notNullable().defaultTo('record'); // 'record' | 'document'
      t.string('table_id', 64).nullable();
      t.string('row_id', 64).nullable();
      t.string('field_id', 64).nullable();
      t.string('attachment_id', 64).nullable();
      t.jsonb('annotation_coords_json').nullable(); // { x, y, w, h }
      t.string('parent_comment_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.comments`)
        .onDelete('CASCADE');
      t.jsonb('content_json').notNullable().defaultTo(JSON.stringify({}));
      t.boolean('is_resolved').notNullable().defaultTo(false);
      t.boolean('is_pinned').notNullable().defaultTo(false);
      t.string('created_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['table_id', 'row_id'], 'idx_comments_table_row');
    });
  }

  // 6. _nc_meta.comment_reactions
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('comment_reactions'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('comment_reactions', (t) => {
      t.string('id', 64).primary();
      t.string('comment_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.comments`)
        .onDelete('CASCADE');
      t.string('user_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.string('emoji', 32).notNullable();
      t.unique(['comment_id', 'user_id', 'emoji']);
    });
  }

  // 7. _nc_meta.record_revisions
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('record_revisions'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('record_revisions', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('table_id', 64).notNullable();
      t.string('row_id', 64).notNullable();
      t.string('action', 16).notNullable(); // 'create' | 'update' | 'delete'
      t.jsonb('changes_json').notNullable().defaultTo(JSON.stringify([]));
      t.string('actor_id', 64).nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['table_id', 'row_id', 'created_at'], 'idx_record_revisions_row');
    });
  }

  // 8. _nc_meta.notifications
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('notifications'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('notifications', (t) => {
      t.string('id', 64).primary();
      t.string('user_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('CASCADE');
      t.string('workspace_id', 64).nullable();
      t.string('type', 48).notNullable();
      t.jsonb('payload_json').notNullable().defaultTo(JSON.stringify({}));
      t.boolean('is_read').notNullable().defaultTo(false);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['user_id', 'is_read'], 'idx_notifications_user_read');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('notifications');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('record_revisions');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('comment_reactions');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('comments');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('view_color_rules');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('view_groups');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('view_sorts');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('view_filters');
}
