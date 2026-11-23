const { expect } = require('chai');
const { assertTestEnvironmentSafety } = require('../setup');
const {
  assertConfiguredTestDbTarget,
  assertLiveTestDbConnection,
} = require('../helpers/assertTestDbTarget');

describe('Test database isolation', function () {
  it('enforces ALLOW_TEST_DATABASE and DB name marker in the loaded env', function () {
    expect(process.env.NODE_ENV).to.equal('test');
    expect(process.env.ALLOW_TEST_DATABASE).to.equal('true');
    expect(process.env.DB_NAME).to.be.a('string').that.is.not.empty;

    const marker = process.env.TEST_DB_NAME_MARKER || '_test';
    expect(process.env.DB_NAME.toLowerCase()).to.include(marker.toLowerCase());

    expect(() => assertTestEnvironmentSafety()).to.not.throw();
  });

  it('requires local DB_HOST unless ALLOW_REMOTE_TEST_DB is set', function () {
    expect(() =>
      assertConfiguredTestDbTarget({
        ...process.env,
        DB_HOST: 'db.example.com',
        ALLOW_REMOTE_TEST_DB: undefined,
      })
    ).to.throw(/not a local address/i);

    expect(() =>
      assertConfiguredTestDbTarget({
        ...process.env,
        DB_HOST: '127.0.0.1',
        ALLOW_REMOTE_TEST_DB: undefined,
      })
    ).to.not.throw();
  });

  it('verifies live connection current_database matches DB_NAME', async function () {
    this.timeout(15000);
    await assertLiveTestDbConnection(process.env);
  });


  it('would reject a production-like DB name when marker does not match', function () {
    const originalName = process.env.DB_NAME;
    const originalMarker = process.env.TEST_DB_NAME_MARKER;
    try {
      process.env.DB_NAME = 'production_only';
      process.env.TEST_DB_NAME_MARKER = '_test';
      expect(() => assertTestEnvironmentSafety()).to.throw(/must include/i);
    } finally {
      process.env.DB_NAME = originalName;
      if (originalMarker === undefined) {
        delete process.env.TEST_DB_NAME_MARKER;
      } else {
        process.env.TEST_DB_NAME_MARKER = originalMarker;
      }
    }
  });

  it('rejects TEST_DB_NAME_MARKER equal to full DB_NAME', function () {
    const originalName = process.env.DB_NAME;
    const originalMarker = process.env.TEST_DB_NAME_MARKER;
    const originalProd = process.env.PRODUCTION_DB_NAME;
    try {
      process.env.DB_NAME = 'filter';
      process.env.TEST_DB_NAME_MARKER = 'filter';
      delete process.env.PRODUCTION_DB_NAME;
      expect(() => assertTestEnvironmentSafety()).to.throw(/must not equal DB_NAME/i);
    } finally {
      process.env.DB_NAME = originalName;
      process.env.TEST_DB_NAME_MARKER = originalMarker;
      if (originalProd === undefined) {
        delete process.env.PRODUCTION_DB_NAME;
      } else {
        process.env.PRODUCTION_DB_NAME = originalProd;
      }
    }
  });
});

