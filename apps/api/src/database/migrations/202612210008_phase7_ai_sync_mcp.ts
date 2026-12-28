import type { Knex } from 'knex';

const META = '_nc_meta';

export async function up(knex: Knex): Promise<void> {
  // 1. M7.1 AI Gateway encrypted provider configs
  await knex.schema.withSchema(META).createTable('ai_providers', (t) => {
    t.string('id', 40).primary();
    t.string('workspace_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.workspaces`)
      .onDelete('CASCADE');
    t.string('provider', 32).notNullable(); // openai | anthropic | gemini | ollama | local_mock
    t.string('title', 160).notNullable();
    t.text('api_key_enc').nullable(); // AES-256-GCM encrypted
    t.string('key_hint', 32).nullable();
    t.text('base_url').nullable();
    t.string('default_model', 120).notNullable();
    t.jsonb('models_json').notNullable().defaultTo(knex.raw(`'[]'::jsonb`));
    t.boolean('is_default').notNullable().defaultTo(false);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.jsonb('settings_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.string('created_by', 40).nullable();
    t.timestamps(true, true);
    t.unique(['workspace_id', 'provider']);
  });

  // 2. M7.2 RoyAI Chat Sessions (with tool-call history & destructive confirmations)
  await knex.schema.withSchema(META).createTable('ai_chat_sessions', (t) => {
    t.string('id', 40).primary();
    t.string('workspace_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.workspaces`)
      .onDelete('CASCADE');
    t.string('base_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.bases`)
      .onDelete('CASCADE');
    t.string('user_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.users`)
      .onDelete('CASCADE');
    t.string('title', 255).notNullable().defaultTo('New RoyAI Chat');
    t.string('provider', 32).nullable();
    t.string('model', 120).nullable();
    t.jsonb('messages_json').notNullable().defaultTo(knex.raw(`'[]'::jsonb`));
    t.jsonb('pending_confirmations_json').notNullable().defaultTo(knex.raw(`'[]'::jsonb`));
    t.timestamps(true, true);
    t.index(['base_id', 'user_id']);
  });

  // 3. M7.3 Sync Engine Configs & Run Logs (BullMQ)
  await knex.schema.withSchema(META).createTable('sync_configs', (t) => {
    t.string('id', 40).primary();
    t.string('base_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.bases`)
      .onDelete('CASCADE');
    t.string('target_table_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.tables`)
      .onDelete('CASCADE');
    t.string('title', 255).notNullable();
    t.string('sync_type', 32).notNullable(); // nocodb | calendar | app | custom
    t.text('source_config_enc').nullable(); // AES-256-GCM encrypted headers/tokens/URLs
    t.jsonb('source_meta_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.string('schedule_cron', 64).nullable();
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamp('last_run_at', { useTz: true }).nullable();
    t.string('last_status', 32).nullable();
    t.jsonb('last_summary_json').nullable();
    t.string('created_by', 40).nullable();
    t.timestamps(true, true);
    t.index(['base_id']);
  });

  await knex.schema.withSchema(META).createTable('sync_runs', (t) => {
    t.string('id', 40).primary();
    t.string('sync_config_id', 40)
      .notNullable()
      .references('id')
      .inTable(`${META}.sync_configs`)
      .onDelete('CASCADE');
    t.string('status', 32).notNullable().defaultTo('running');
    t.string('trigger_mode', 32).notNullable().defaultTo('manual');
    t.integer('inserted_count').notNullable().defaultTo(0);
    t.integer('updated_count').notNullable().defaultTo(0);
    t.integer('skipped_count').notNullable().defaultTo(0);
    t.text('error_message').nullable();
    t.jsonb('details_json').notNullable().defaultTo(knex.raw(`'{}'::jsonb`));
    t.integer('duration_ms').notNullable().defaultTo(0);
    t.timestamp('started_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('finished_at', { useTz: true }).nullable();
    t.index(['sync_config_id', 'started_at']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(META).dropTableIfExists('sync_runs');
  await knex.schema.withSchema(META).dropTableIfExists('sync_configs');
  await knex.schema.withSchema(META).dropTableIfExists('ai_chat_sessions');
  await knex.schema.withSchema(META).dropTableIfExists('ai_providers');
}
