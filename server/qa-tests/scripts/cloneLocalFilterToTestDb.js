/**
 * If filter_app_test is empty/missing schema, recreate it from local `filter` template.
 * Local only — does not touch Render/production.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env.test') });
const { Client } = require('pg');

async function main() {
  const cfg = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
  };

  const testName = process.env.DB_NAME?.trim() || 'filter_app_test';
  const sourceName = 'filter';

  const testDb = new Client({ ...cfg, database: testName });
  let count = 0;
  let hasSchema = true;
  try {
    await testDb.connect();
    const r = await testDb.query('SELECT COUNT(*)::int AS c FROM categories');
    count = r.rows[0].c;
  } catch (err) {
    hasSchema = false;
    console.log('Test DB schema check:', err.message);
  } finally {
    try {
      await testDb.end();
    } catch (_e) {
      /* ignore */
    }
  }

  if (hasSchema && count > 0) {
    console.log(`Test DB ${testName} has ${count} categories; leaving as-is`);
    return;
  }

  console.log(`Recreating ${testName} from local template ${sourceName}...`);
  const admin = new Client({ ...cfg, database: 'postgres' });
  await admin.connect();
  await admin.query(
    `SELECT pg_terminate_backend(pid)
     FROM pg_stat_activity
     WHERE datname = ANY($1::text[])
       AND pid <> pg_backend_pid()`,
    [[testName, sourceName]]
  );
  await admin.query(`DROP DATABASE IF EXISTS ${testName}`);
  await admin.query(`CREATE DATABASE ${testName} TEMPLATE ${sourceName}`);
  await admin.end();
  console.log('Clone complete');
}

main().catch((err) => {
  console.error('clone failed:', err.message);
  process.exit(1);
});
