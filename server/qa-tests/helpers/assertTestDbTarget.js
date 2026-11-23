const { Client } = require('pg');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function normalizeHostOrAddr(value) {
  if (value == null) return '';
  // inet_server_addr() may return "127.0.0.1/32" or "::1/128"
  return String(value).trim().toLowerCase().split('/')[0];
}

function isLoopbackAddress(addr) {
  const normalized = normalizeHostOrAddr(addr);
  if (!normalized) return false;
  if (LOCAL_HOSTS.has(normalized)) return true;
  if (normalized.startsWith('127.')) return true;
  return false;
}

function isLocalDbHost(host) {
  if (!host) return false;
  return isLoopbackAddress(host) || LOCAL_HOSTS.has(String(host).trim().toLowerCase());
}

/**
 * Sync checks on configured host/name before any connection.
 */
function assertConfiguredTestDbTarget(env = process.env) {
  const host = (env.DB_HOST || '').trim().toLowerCase();
  const allowRemote = env.ALLOW_REMOTE_TEST_DB === 'true';

  if (!allowRemote && !isLocalDbHost(host)) {
    throw new Error(
      `Tests blocked: DB_HOST "${env.DB_HOST}" is not a local address. ` +
        `Use localhost/127.0.0.1 for QA, or set ALLOW_REMOTE_TEST_DB=true only for a verified isolated remote test DB.`
    );
  }

  const dbName = env.DB_NAME?.trim();
  const productionDbName = env.PRODUCTION_DB_NAME?.trim();
  if (productionDbName && dbName && dbName === productionDbName) {
    throw new Error(
      `Tests blocked: configured DB_NAME matches PRODUCTION_DB_NAME ("${productionDbName}").`
    );
  }
}

/**
 * Connect and verify the live session targets the intended isolated test database.
 */
async function assertLiveTestDbConnection(env = process.env) {
  assertConfiguredTestDbTarget(env);

  const expectedDb = env.DB_NAME?.trim();
  const host = (env.DB_HOST || '').trim();
  const allowRemote = env.ALLOW_REMOTE_TEST_DB === 'true';

  const client = new Client({
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 5432),
    database: expectedDb,
    connectionTimeoutMillis: 10000,
  });

  await client.connect();
  try {
    const { rows } = await client.query(
      'SELECT current_database() AS db, inet_server_addr()::text AS addr'
    );
    const liveDb = rows[0]?.db;
    const liveAddr = rows[0]?.addr;

    if (liveDb !== expectedDb) {
      throw new Error(
        `Tests blocked: connected to database "${liveDb}" but DB_NAME is "${expectedDb}".`
      );
    }

    const marker = (env.TEST_DB_NAME_MARKER || '_test').toLowerCase();
    if (!String(liveDb).toLowerCase().includes(marker)) {
      throw new Error(
        `Tests blocked: live database "${liveDb}" does not include test marker "${marker}".`
      );
    }

    if (env.PRODUCTION_DB_NAME?.trim() && liveDb === env.PRODUCTION_DB_NAME.trim()) {
      throw new Error(
        `Tests blocked: live database matches PRODUCTION_DB_NAME ("${liveDb}").`
      );
    }

    // inet_server_addr() is null for some local setups; when present, require loopback
    // unless remote test DB is explicitly allowed.
    if (!allowRemote && liveAddr && !isLoopbackAddress(liveAddr)) {
      throw new Error(
        `Tests blocked: server address "${liveAddr}" is not loopback (host configured as "${host}").`
      );
    }
  } finally {
    await client.end();
  }
}

module.exports = {
  LOCAL_HOSTS,
  isLocalDbHost,
  isLoopbackAddress,
  normalizeHostOrAddr,
  assertConfiguredTestDbTarget,
  assertLiveTestDbConnection,
};
