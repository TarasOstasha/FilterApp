const { expect } = require('chai');
const pool = require('../../config/dbConfig');
const { getTestAgent } = require('../helpers/testServer');

describe('Public API smoke (remains unauthenticated)', function () {
  this.timeout(120000);

  let agent;
  let sampleCategoryId;

  before(async function () {
    agent = getTestAgent();
    const { rows } = await pool.query(
      'SELECT category_id FROM categories ORDER BY category_id ASC LIMIT 1'
    );
    sampleCategoryId = rows[0]?.category_id ?? null;
  });

  it('product listing remains public', async function () {
    const res = await agent.get('/api/products').query({ limit: 27, offset: 0 });
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('products');
  });

  it('product search works', async function () {
    const res = await agent.get('/api/products').query({
      searchTerms: 'a',
      limit: 27,
      offset: 0,
      sortBy: 'most_popular',
    });
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('products');
  });

  it('category filtering works', async function () {
    if (sampleCategoryId == null) this.skip();
    const res = await agent.get('/api/products').query({
      catId: sampleCategoryId,
      limit: 27,
      offset: 0,
    });
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('products');
  });

  it('dynamic facets work', async function () {
    const query = { catId: sampleCategoryId };
    if (sampleCategoryId == null) delete query.catId;
    const res = await agent.get('/api/dynamic-filters').query(query);
    expect(res.status).to.equal(200);
  });

  it('width and height range endpoints work', async function () {
    const widthRes = await agent.get('/api/products/width-range');
    expect(widthRes.status).to.equal(200);
    expect(widthRes.body).to.include.keys('min', 'max');

    const heightRes = await agent.get('/api/products/height-range');
    expect(heightRes.status).to.equal(200);
    expect(heightRes.body).to.include.keys('min', 'max');
  });

  it('price filtering works', async function () {
    const rangeRes = await agent.get('/api/products/price-range');
    expect(rangeRes.status).to.equal(200);

    const listRes = await agent.get('/api/products').query({
      'Product Price': '0,5000',
      limit: 27,
      offset: 0,
    });
    expect(listRes.status).to.equal(200);
    expect(listRes.body).to.have.property('products');
  });

  it('pagination works with default 27', async function () {
    const res = await agent.get('/api/products').query({ offset: 0 });
    expect(res.status).to.equal(200);
    expect(res.body.products).to.be.an('array');
    expect(res.body.products.length).to.be.at.most(27);
  });

  it('sorting works for supported options', async function () {
    for (const sortBy of ['most_popular', 'price_asc', 'price_desc']) {
      const res = await agent.get('/api/products').query({
        sortBy,
        limit: 27,
        offset: 0,
      });
      expect(res.status, `sortBy=${sortBy}`).to.equal(200);
    }
  });

  it('rejects negative pagination without erroring the server', async function () {
    const res = await agent.get('/api/products').query({
      limit: -5,
      offset: -10,
    });
    expect(res.status).to.equal(200);
    expect(res.body.products).to.be.an('array');
    expect(res.body.products.length).to.be.at.most(27);
  });
});
