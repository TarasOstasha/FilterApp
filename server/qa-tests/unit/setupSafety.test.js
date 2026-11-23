const { expect } = require('chai');
const { assertTestEnvironmentSafety } = require('../setup');

describe('Test database isolation', function () {
  it('enforces ALLOW_TEST_DATABASE and DB name marker in the loaded env', function () {
    expect(process.env.NODE_ENV).to.equal('test');
    expect(process.env.ALLOW_TEST_DATABASE).to.equal('true');
    expect(process.env.DB_NAME).to.be.a('string').that.is.not.empty;

    const marker = process.env.TEST_DB_NAME_MARKER || '_test';
    expect(process.env.DB_NAME.toLowerCase()).to.include(marker.toLowerCase());

    expect(() => assertTestEnvironmentSafety()).to.not.throw();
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
});
