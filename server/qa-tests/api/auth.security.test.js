const { expect } = require('chai');
const fs = require('fs');
const path = require('path');
const { getTestAgent } = require('../helpers/testServer');
const {
  signTestToken,
  signExpiredToken,
  authHeader,
  ensureTestAdmin,
} = require('../helpers/authTestUtils');

describe('Authentication security', function () {
  this.timeout(60000);

  let agent;
  let testAdmin;

  before(async function () {
    agent = getTestAgent();
    testAdmin = await ensureTestAdmin();
  });

  after(async function () {
    if (testAdmin?.cleanup) await testAdmin.cleanup();
  });

  it('rejects protected routes with missing JWT', async function () {
    const res = await agent.get('/api/products/by-code/ANYCODE');
    expect(res.status).to.equal(401);
  });

  it('rejects protected routes with invalid JWT', async function () {
    const res = await agent
      .get('/api/products/by-code/ANYCODE')
      .set(authHeader('not-a-real-jwt'));
    expect(res.status).to.equal(401);
  });

  it('rejects protected routes with expired JWT', async function () {
    const token = signExpiredToken({ id: testAdmin.id, username: testAdmin.username });
    const res = await agent
      .get('/api/products/by-code/ANYCODE')
      .set(authHeader(token));
    expect(res.status).to.equal(401);
  });

  it('accepts a valid JWT on a protected route (404 for missing product is OK)', async function () {
    const token = signTestToken({ id: testAdmin.id, username: testAdmin.username });
    const res = await agent
      .get('/api/products/by-code/__qa_missing_product__')
      .set(authHeader(token));
    expect(res.status).to.be.oneOf([200, 404]);
    expect(res.status).to.not.equal(401);
  });

  it('requires JWT for password change', async function () {
    const res = await agent.post('/api/admin/change-password').send({
      oldPassword: testAdmin.password,
      newPassword: 'NewPass12',
    });
    expect(res.status).to.equal(401);
  });

  it('rejects password change with wrong current password', async function () {
    const token = signTestToken({ id: testAdmin.id, username: testAdmin.username });
    const res = await agent
      .post('/api/admin/change-password')
      .set(authHeader(token))
      .send({
        oldPassword: 'WrongPass1',
        newPassword: 'NewPass12',
      });
    expect(res.status).to.equal(401);
  });

  it('allows password change with valid JWT and correct current password', async function () {
    const token = signTestToken({ id: testAdmin.id, username: testAdmin.username });
    const nextPassword = 'NewPass12';
    const res = await agent
      .post('/api/admin/change-password')
      .set(authHeader(token))
      .send({
        oldPassword: testAdmin.password,
        newPassword: nextPassword,
      });
    expect(res.status).to.equal(200);

    // restore original password for cleanup isolation
    const restore = await agent
      .post('/api/admin/change-password')
      .set(authHeader(token))
      .send({
        oldPassword: nextPassword,
        newPassword: testAdmin.password,
      });
    expect(restore.status).to.equal(200);
  });

  it('issues a token on valid login', async function () {
    const res = await agent.post('/api/admin/login').send({
      username: testAdmin.username,
      password: testAdmin.password,
    });
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('token').that.is.a('string');
  });

  it('does not contain plaintext password logging in authController source', function () {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../../controllers/authController.js'),
      'utf8'
    );
    expect(src).to.not.match(/console\.log\([^)]*password/i);
  });
});
