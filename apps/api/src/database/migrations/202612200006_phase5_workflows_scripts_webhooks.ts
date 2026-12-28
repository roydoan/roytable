import type { Knex } from 'knex';

const META_SCHEMA = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // 1. _nc_meta.workflows
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('workflows'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('workflows', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('folder_id', 64).nullable();
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.boolean('is_active').notNullable().defaultTo(false);
      t.string('run_as_mode', 32).notNullable().defaultTo('service_account');
      t.jsonb('error_notify_users_json').notNullable().defaultTo(JSON.stringify([]));
      t.jsonb('draft_graph_json')
        .notNullable()
        .defaultTo(JSON.stringify({ nodes: [], edges: [] }));
      t.jsonb('published_graph_json').nullable();
      t.integer('version').notNullable().defaultTo(1);
      t.string('created_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['base_id', 'is_active'], 'idx_workflows_base_active');
    });
  }

  // 2. _nc_meta.workflow_runs
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('workflow_runs'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('workflow_runs', (t) => {
      t.string('id', 64).primary();
      t.string('workflow_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.workflows`)
        .onDelete('CASCADE');
      t.integer('version').notNullable().defaultTo(1);
      t.string('status', 24).notNullable().defaultTo('queued');
      t.string('trigger_type', 64).nullable();
      t.jsonb('trigger_payload_json').notNullable().defaultTo(JSON.stringify({}));
      t.jsonb('context_json').notNullable().defaultTo(JSON.stringify({}));
      t.jsonb('response_json').nullable();
      t.text('error_message').nullable();
      t.timestamp('started_at', { useTz: true }).nullable();
      t.timestamp('finished_at', { useTz: true }).nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['workflow_id', 'created_at'], 'idx_workflow_runs_wf_created');
    });
  }

  // 3. _nc_meta.workflow_step_logs (powers Run Playback)
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('workflow_step_logs'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('workflow_step_logs', (t) => {
      t.string('id', 64).primary();
      t.string('run_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.workflow_runs`)
        .onDelete('CASCADE');
      t.string('node_id', 64).notNullable();
      t.string('node_label', 255).notNullable();
      t.string('node_type', 64).notNullable();
      t.string('status', 24).notNullable().defaultTo('running');
      t.jsonb('input_json').notNullable().defaultTo(JSON.stringify({}));
      t.jsonb('output_json').nullable();
      t.text('error_message').nullable();
      t.integer('duration_ms').notNullable().defaultTo(0);
      t.timestamp('executed_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['run_id', 'executed_at'], 'idx_workflow_step_logs_run');
    });
  }

  // 4. _nc_meta.scripts
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('scripts'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('scripts', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('folder_id', 64).nullable();
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.text('code').notNullable().defaultTo('');
      t.jsonb('settings_json').notNullable().defaultTo(JSON.stringify({ timeoutMs: 5000 }));
      t.string('created_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['base_id'], 'idx_scripts_base');
    });
  }

  // 5. _nc_meta.script_runs
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('script_runs'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('script_runs', (t) => {
      t.string('id', 64).primary();
      t.string('script_id', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.scripts`)
        .onDelete('CASCADE');
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('status', 24).notNullable().defaultTo('succeeded');
      t.jsonb('outputs_json').notNullable().defaultTo(JSON.stringify([]));
      t.jsonb('logs_json').notNullable().defaultTo(JSON.stringify([]));
      t.text('error_message').nullable();
      t.integer('duration_ms').notNullable().defaultTo(0);
      t.string('actor_id', 64).nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['script_id', 'created_at'], 'idx_script_runs_script');
    });
  }

  // 6. _nc_meta.webhooks
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('webhooks'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('webhooks', (t) => {
      t.string('id', 64).primary();
      t.string('base_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.bases`)
        .onDelete('CASCADE');
      t.string('table_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.tables`)
        .onDelete('CASCADE');
      t.string('view_id', 64).nullable();
      t.string('title', 255).notNullable();
      t.string('event', 32).notNullable().defaultTo('after.insert');
      t.jsonb('watched_field_ids_json').notNullable().defaultTo(JSON.stringify([]));
      t.jsonb('condition_json').notNullable().defaultTo(JSON.stringify({}));
      t.text('url').notNullable();
      t.string('method', 12).notNullable().defaultTo('POST');
      t.jsonb('headers_json').notNullable().defaultTo(JSON.stringify({}));
      t.text('payload_template').nullable();
      t.string('secret_token', 255).nullable();
      t.boolean('is_active').notNullable().defaultTo(true);
      t.integer('max_retries').notNullable().defaultTo(2);
      t.string('created_by', 64)
        .nullable()
        .references('id')
        .inTable(`${META_SCHEMA}.users`)
        .onDelete('SET NULL');
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['table_id', 'event', 'is_active'], 'idx_webhooks_table_event');
    });
  }

  // 7. _nc_meta.webhook_logs
  if (!(await knex.schema.withSchema(META_SCHEMA).hasTable('webhook_logs'))) {
    await knex.schema.withSchema(META_SCHEMA).createTable('webhook_logs', (t) => {
      t.string('id', 64).primary();
      t.string('webhook_id', 64)
        .notNullable()
        .references('id')
        .inTable(`${META_SCHEMA}.webhooks`)
        .onDelete('CASCADE');
      t.string('event', 32).notNullable();
      t.string('row_id', 64).nullable();
      t.integer('status_code').nullable();
      t.boolean('success').notNullable().defaultTo(false);
      t.integer('attempt').notNullable().defaultTo(1);
      t.jsonb('request_json').notNullable().defaultTo(JSON.stringify({}));
      t.text('response_text').nullable();
      t.text('error_message').nullable();
      t.integer('duration_ms').notNullable().defaultTo(0);
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['webhook_id', 'created_at'], 'idx_webhook_logs_wh_created');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('webhook_logs');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('webhooks');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('script_runs');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('scripts');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('workflow_step_logs');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('workflow_runs');
  await knex.schema.withSchema(META_SCHEMA).dropTableIfExists('workflows');
}
