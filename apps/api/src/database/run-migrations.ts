import { createKnexInstance } from './knex.config';

async function main() {
  const action = process.argv[2] || 'latest';
  const db = createKnexInstance();
  try {
    await db.raw('CREATE SCHEMA IF NOT EXISTS "_nc_meta"');
    if (action === 'rollback') {
      const [batchNo, log] = await db.migrate.rollback();
      console.log(`Rolled back batch ${batchNo}:`, log);
    } else {
      const [batchNo, log] = await db.migrate.latest();
      console.log(`Migrated batch ${batchNo}:`, log.length ? log : 'Already up to date');
    }
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
