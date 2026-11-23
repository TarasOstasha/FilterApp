/**
 * Ensures the dedicated QA database from .env.test exists.
 * Does not print credentials.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env.test') });
const { Client } = require('pg');

async function main() {
  const dbName = process.env.DB_NAME?.trim();
  if (!dbName) {
    throw new Error('DB_NAME missing in .env.test');
  }

  const admin = new Client({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: 'postgres',
  });

  await admin.connect();
  const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (existing.rowCount === 0) {
    // identifiers cannot be parameterized; dbName comes from local env only
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
      throw new Error('Refusing to create DB with unsafe name');
    }
    await admin.query(`CREATE DATABASE ${dbName}`);
    console.log(`Created database ${dbName}`);
  } else {
    console.log(`Database ${dbName} already exists`);
  }
  await admin.end();
}

main().catch((err) => {
  console.error('ensureTestDb failed:', err.message);
  process.exit(1);
});
