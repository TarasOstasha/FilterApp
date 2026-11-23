const ALLOWED_HOSTS = new Set(['cdn4.volusion.store', 'www.xyzdisplays.com']);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
]);

function isPrivateOrSpecialIp(hostname) {
  const host = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase();

  if (host === '::1' || host === '0.0.0.0') return true;

  // IPv4
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (m) {
    const parts = m.slice(1).map((p) => Number(p));
    if (parts.some((n) => n > 255)) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }

  return false;
}

/**
 * Returns true if urlString is an allowed HTTPS image origin for the proxy.
 */
function isAllowedImageUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;

    const hostname = parsed.hostname.toLowerCase();
    if (BLOCKED_HOSTNAMES.has(hostname)) return false;
    if (isPrivateOrSpecialIp(hostname)) return false;
    if (!ALLOWED_HOSTS.has(hostname)) return false;

    return true;
  } catch {
    return false;
  }
}

function resolveRedirectUrl(currentUrl, locationHeader) {
  if (!locationHeader || typeof locationHeader !== 'string') return null;
  try {
    return new URL(locationHeader, currentUrl).toString();
  } catch {
    return null;
  }
}

module.exports = {
  ALLOWED_HOSTS,
  isAllowedImageUrl,
  isPrivateOrSpecialIp,
  resolveRedirectUrl,
};
