const { expect } = require('chai');
const {
  isAllowedImageUrl,
  isPrivateOrSpecialIp,
  resolveRedirectUrl,
} = require('../../utils/imageProxyUrl');

describe('imageProxyUrl allowlist', function () {
  it('allows Volusion CDN and xyzdisplays HTTPS URLs', function () {
    expect(isAllowedImageUrl('https://cdn4.volusion.store/v/vspfiles/photos/a.jpg')).to.equal(
      true
    );
    expect(isAllowedImageUrl('https://www.xyzdisplays.com/v/vspfiles/photos/a.jpg')).to.equal(
      true
    );
  });

  it('rejects http, foreign hosts, userinfo, and non-443 ports', function () {
    expect(isAllowedImageUrl('http://cdn4.volusion.store/a.jpg')).to.equal(false);
    expect(isAllowedImageUrl('https://evil.com/a.jpg')).to.equal(false);
    expect(
      isAllowedImageUrl('https://user:pass@cdn4.volusion.store/a.jpg')
    ).to.equal(false);
    expect(isAllowedImageUrl('https://cdn4.volusion.store:8443/a.jpg')).to.equal(false);
  });

  it('rejects localhost, private IPs, and metadata endpoints', function () {
    expect(isAllowedImageUrl('https://127.0.0.1/a.jpg')).to.equal(false);
    expect(isAllowedImageUrl('https://10.0.0.5/a.jpg')).to.equal(false);
    expect(isAllowedImageUrl('https://192.168.1.1/a.jpg')).to.equal(false);
    expect(isAllowedImageUrl('https://169.254.169.254/latest/meta-data/')).to.equal(false);
    expect(isAllowedImageUrl('https://localhost/a.jpg')).to.equal(false);
    expect(isPrivateOrSpecialIp('127.0.0.1')).to.equal(true);
    expect(isPrivateOrSpecialIp('8.8.8.8')).to.equal(false);
  });

  it('resolves relative redirect locations against the current URL', function () {
    const next = resolveRedirectUrl(
      'https://cdn4.volusion.store/v/a.jpg',
      '/v/b.jpg'
    );
    expect(next).to.equal('https://cdn4.volusion.store/v/b.jpg');
  });
});
