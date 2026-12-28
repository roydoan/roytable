import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasUsage = await knex.schema.withSchema('_nc_meta').hasTable('ai_usage_logs');
  if (!hasUsage) {
    await knex.schema.withSchema('_nc_meta').createTable('ai_usage_logs', (t) => {
      t.string('id', 40).primary();
      t.string('workspace_id', 40).notNullable().index();
      t.string('provider', 40).notNullable();
      t.string('model', 120).notNullable();
      t.string('feature', 40).notNullable().defaultTo('chat');
      t.integer('prompt_tokens').notNullable().defaultTo(0);
      t.integer('completion_tokens').notNullable().defaultTo(0);
      t.integer('total_tokens').notNullable().defaultTo(0);
      t.integer('latency_ms').notNullable().defaultTo(0);
      t.string('status', 20).notNullable().defaultTo('ok');
      t.text('error_message').nullable();
      t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
      t.index(['workspace_id', 'created_at']);
    });
  }

  const hasGuardrails = await knex.schema.withSchema('_nc_meta').hasTable('ai_guardrails');
  if (!hasGuardrails) {
    await knex.schema.withSchema('_nc_meta').createTable('ai_guardrails', (t) => {
      t.string('workspace_id', 40).primary();
      t.boolean('enabled').notNullable().defaultTo(false);
      t.integer('daily_request_limit').nullable();
      t.integer('daily_token_limit').nullable();
      t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema('_nc_meta').dropTableIfExists('ai_usage_logs');
  await knex.schema.withSchema('_nc_meta').dropTableIfExists('ai_guardrails');
}
