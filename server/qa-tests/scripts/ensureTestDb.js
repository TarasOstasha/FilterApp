/**
 * Creates the dedicated QA database from .env.test if it does not exist.
 *
 * Safety:
 * - Loads only .env.test
 * - Requires ALLOW_TEST_DATABASE=true
 * - Requires local DB_HOST (localhost / 127.0.0.1 / ::1) unless ALLOW_REMOTE_TEST_DB=true
 * - Refuses DB_NAME equal to PRODUCTION_DB_NAME
 * - Never DROP / TEMPLATE / terminate backends
 * - Does not print credentials
 *
 * Usage (from server/):
 *   node qa-tests/scripts/ensureTestDb.js
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env.test') });
const { Client } = require('pg');
const {
  assertConfiguredTestDbTarget,
  isLocalDbHost,
} = require('../helpers/assertTestDbTarget');

async function main() {
  if (process.env.ALLOW_TEST_DATABASE !== 'true') {
    throw new Error('Refusing to run: set ALLOW_TEST_DATABASE=true in .env.test');
  }

  assertConfiguredTestDbTarget(process.env);

  const dbName = process.env.DB_NAME?.trim();
  if (!dbName) {
    throw new Error('DB_NAME missing in .env.test');
  }
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error('Refusing to create DB with unsafe name');
  }

  const productionDbName = process.env.PRODUCTION_DB_NAME?.trim();
  if (productionDbName && dbName === productionDbName) {
    throw new Error('Refusing to create a database named the same as PRODUCTION_DB_NAME');
  }

  const marker = process.env.TEST_DB_NAME_MARKER || '_test';
  if (!dbName.toLowerCase().includes(marker.toLowerCase())) {
    throw new Error(`Refusing to create DB_NAME that does not include marker "${marker}"`);
  }

  if (!isLocalDbHost(process.env.DB_HOST) && process.env.ALLOW_REMOTE_TEST_DB !== 'true') {
    throw new Error('Refusing non-local DB_HOST without ALLOW_REMOTE_TEST_DB=true');
  }

  const admin = new Client({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: 'postgres',
    connectionTimeoutMillis: 10000,
  });

  await admin.connect();
  try {
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE ${dbName}`);
      console.log(`Created empty database ${dbName}`);
      console.log('Load schema/data manually (pg_dump/restore). This script never clones or drops.');
    } else {
      console.log(`Database ${dbName} already exists (no changes made)`);
    }
  } finally {
    await admin.end();
  }
}

main().catch((err) => {
  console.error('ensureTestDb failed:', err.message);
  process.exit(1);
});
