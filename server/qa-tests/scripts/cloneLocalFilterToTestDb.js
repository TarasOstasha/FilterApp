/**
 * Previously this script could DROP a database and CREATE ... TEMPLATE filter,
 * and terminate backends — unsafe if env pointed at the wrong host/name.
 *
 * Destructive clone/drop/terminate behavior has been REMOVED.
 *
 * Safe alternatives:
 *   1) node qa-tests/scripts/ensureTestDb.js
 *      → creates an empty local test DB if missing
 *   2) Manually restore a dump into that DB, e.g.:
 *        pg_dump -Fc filter > filter_local.dump
 *        pg_restore -d filter_app_test filter_local.dump
 *
 * This script only validates that .env.test looks like a local isolated target
 * and exits without modifying any database.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env.test') });
const { assertConfiguredTestDbTarget } = require('../helpers/assertTestDbTarget');

function main() {
  if (process.env.ALLOW_TEST_DATABASE !== 'true') {
    throw new Error('Refusing to run: set ALLOW_TEST_DATABASE=true in .env.test');
  }

  assertConfiguredTestDbTarget(process.env);

  console.error('cloneLocalFilterToTestDb.js no longer drops, terminates, or clones databases.');
  console.error('Use ensureTestDb.js + a manual pg_dump/pg_restore for local fixtures.');
  process.exit(2);
}

try {
  main();
} catch (err) {
  console.error('cloneLocalFilterToTestDb failed:', err.message);
  process.exit(1);
}
