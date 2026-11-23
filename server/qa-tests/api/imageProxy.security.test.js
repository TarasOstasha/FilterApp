const { expect } = require('chai');
const { getTestAgent } = require('../helpers/testServer');

describe('Image proxy security', function () {
  this.timeout(30000);

  let agent;
  let originalFetch;

  before(function () {
    agent = getTestAgent();
  });

  beforeEach(function () {
    originalFetch = global.fetch;
  });

  afterEach(function () {
    global.fetch = originalFetch;
  });

  it('rejects disallowed destinations', async function () {
    const res = await agent
      .get('/api/image-proxy')
      .query({ url: 'https://evil.example.com/x.jpg' });
    expect(res.status).to.equal(403);
  });

  it('rejects localhost and metadata URLs', async function () {
    const blocked = [
      'http://127.0.0.1/secret',
      'https://127.0.0.1/secret',
      'https://169.254.169.254/latest/meta-data/',
      'https://localhost/x.jpg',
    ];
    for (const url of blocked) {
      const res = await agent.get('/api/image-proxy').query({ url });
      expect(res.status, url).to.equal(403);
    }
  });

  it('rejects redirect bypass to private/internal targets', async function () {
    global.fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { Location: 'http://127.0.0.1:5432/' },
      });

    const res = await agent.get('/api/image-proxy').query({
      url: 'https://cdn4.volusion.store/v/vspfiles/photos/safe.jpg',
    });
    expect(res.status).to.equal(403);
  });

  it('allows an allowlisted image response when fetch returns image/*', async function () {
    global.fetch = async (url) => {
      expect(String(url)).to.match(/^https:\/\/cdn4\.volusion\.store\//);
      return new Response(Buffer.from([0xff, 0xd8, 0xff]), {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    };

    const res = await agent.get('/api/image-proxy').query({
      url: 'https://cdn4.volusion.store/v/vspfiles/photos/safe.jpg',
    });
    expect(res.status).to.equal(200);
    expect(res.headers['content-type']).to.match(/^image\/jpeg/i);
  });
});
