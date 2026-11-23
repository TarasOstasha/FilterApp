const { expect } = require('chai');
const pool = require('../../config/dbConfig');
const { getTestAgent } = require('../helpers/testServer');
const { signTestToken, authHeader } = require('../helpers/authTestUtils');

describe('Administrative API authorization', function () {
  this.timeout(120000);

  let agent;
  let token;
  let sampleCategoryId;

  before(async function () {
    agent = getTestAgent();
    token = signTestToken({ id: 1, username: 'qa_authz_admin' });

    const { rows } = await pool.query(
      'SELECT category_id FROM categories ORDER BY category_id ASC LIMIT 1'
    );
    sampleCategoryId = rows[0]?.category_id;
    if (sampleCategoryId == null) {
      this.skip();
    }
  });

  it('rejects unauthorized product creation', async function () {
    const res = await agent.post('/api/products/by-code').send({
      product_code: 'QA_UNAUTH_CREATE',
      product_name: 'Nope',
      product_link: 'https://example.com/p',
      product_img_link: 'https://cdn4.volusion.store/x.jpg',
      product_price: 10,
      category_ids: String(sampleCategoryId),
    });
    expect(res.status).to.equal(401);
  });

  it('rejects unauthorized product update', async function () {
    const res = await agent.put('/api/products/by-code/QA_UNAUTH').send({
      product_name: 'Nope',
      product_link: 'https://example.com/p',
      product_img_link: 'https://cdn4.volusion.store/x.jpg',
      product_price: 10,
      category_ids: String(sampleCategoryId),
    });
    expect(res.status).to.equal(401);
  });

  it('rejects unauthorized product deletion', async function () {
    const res = await agent.delete('/api/products/by-code/QA_UNAUTH');
    expect(res.status).to.equal(401);
  });

  it('rejects unauthorized category modifications', async function () {
    const createRes = await agent.post('/api/category').send({
      category_id: 99999901,
      category_name: 'Unauthorized',
    });
    expect(createRes.status).to.equal(401);

    const updateRes = await agent.put('/api/category/by-category-id/1').send({
      category_name: 'Unauthorized',
    });
    expect(updateRes.status).to.equal(401);

    const deleteRes = await agent.delete('/api/category/by-category-id/1');
    expect(deleteRes.status).to.equal(401);
  });

  it('rejects unauthorized filter field modifications', async function () {
    const createRes = await agent.post('/api/filterField').send({
      field_name: 'Unauthorized_Field',
      field_type: 'checkbox',
      allowed_values: 'A',
      sort_order: 1,
    });
    expect(createRes.status).to.equal(401);

    const updateRes = await agent.put('/api/filterField/by-id/1').send({
      field_name: 'Unauthorized_Field',
      field_type: 'checkbox',
      allowed_values: 'A',
      sort_order: 1,
    });
    expect(updateRes.status).to.equal(401);

    const deleteRes = await agent.delete('/api/filterField/by-id/1');
    expect(deleteRes.status).to.equal(401);
  });

  it('rejects unauthorized CSV imports', async function () {
    const res = await agent
      .post('/api/upload-csv/product')
      .attach('file', Buffer.from('product_code\nX\n'), 'products.csv');
    expect(res.status).to.equal(401);
  });

  it('rejects unauthorized export', async function () {
    const res = await agent.get('/api/export/categories');
    expect(res.status).to.equal(401);
  });

  it('allows authorized admin product create/get/delete', async function () {
    const code = `QA_SEC_${Date.now()}`;
    const payload = {
      product_code: code,
      product_name: 'QA Security Product',
      product_link: 'https://www.xyzdisplays.com/p/qa-sec.htm',
      product_img_link: 'https://cdn4.volusion.store/qa-sec.jpg',
      product_price: 12.34,
      category_ids: String(sampleCategoryId),
    };

    const createRes = await agent
      .post('/api/products/by-code')
      .set(authHeader(token))
      .send(payload);
    expect(createRes.status).to.equal(201);

    const getRes = await agent
      .get(`/api/products/by-code/${encodeURIComponent(code)}`)
      .set(authHeader(token));
    expect(getRes.status).to.equal(200);
    expect(getRes.body.product.product_code).to.equal(code);

    const delRes = await agent
      .delete(`/api/products/by-code/${encodeURIComponent(code)}`)
      .set(authHeader(token));
    expect(delRes.status).to.equal(200);
  });

  it('allows authorized embed settings update', async function () {
    const getRes = await agent.get('/api/embed-settings');
    expect(getRes.status).to.equal(200);
    const enabled = getRes.body.enabled !== false;

    const putRes = await agent
      .put('/api/embed-settings')
      .set(authHeader(token))
      .send({ enabled });
    expect(putRes.status).to.equal(200);
  });
});
