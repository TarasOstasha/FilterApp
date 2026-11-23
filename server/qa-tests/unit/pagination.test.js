const { expect } = require('chai');
const { parsePagination, DEFAULT_LIMIT, MAX_LIMIT } = require('../../utils/pagination');

describe('parsePagination', function () {
  it('defaults to 27 / 0', function () {
    expect(parsePagination({})).to.deep.equal({ limit: DEFAULT_LIMIT, offset: 0 });
    expect(DEFAULT_LIMIT).to.equal(27);
  });

  it('rejects or normalizes negative values', function () {
    expect(parsePagination({ limit: '-5', offset: '-1' })).to.deep.equal({
      limit: DEFAULT_LIMIT,
      offset: 0,
    });
  });

  it('applies a maximum pagination limit', function () {
    expect(parsePagination({ limit: String(MAX_LIMIT + 100), offset: '10' })).to.deep.equal({
      limit: MAX_LIMIT,
      offset: 10,
    });
  });

  it('handles malformed numeric input', function () {
    expect(parsePagination({ limit: 'abc', offset: 'xyz' })).to.deep.equal({
      limit: DEFAULT_LIMIT,
      offset: 0,
    });
  });
});
