const createHttpError = require('http-errors');
const { Readable } = require('stream');
const { isAllowedImageUrl, resolveRedirectUrl } = require('../utils/imageProxyUrl');

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 10000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function fetchAllowedImage(startUrl) {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!isAllowedImageUrl(currentUrl)) {
      throw createHttpError(403, 'URL not allowed');
    }

    const upstream = await fetch(currentUrl, {
      headers: { 'User-Agent': 'FilterApp-ImageProxy/1.0' },
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const nextUrl = resolveRedirectUrl(currentUrl, upstream.headers.get('location'));
      if (!nextUrl || !isAllowedImageUrl(nextUrl)) {
        throw createHttpError(403, 'Redirect target not allowed');
      }
      currentUrl = nextUrl;
      continue;
    }

    if (!upstream.ok) {
      throw createHttpError(upstream.status, 'Failed to fetch image');
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      throw createHttpError(502, 'Upstream response is not an image');
    }

    const contentLength = upstream.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_IMAGE_BYTES) {
      throw createHttpError(502, 'Upstream image too large');
    }

    return { upstream, contentType };
  }

  throw createHttpError(403, 'Too many redirects');
}

module.exports.proxyImage = async (req, res, next) => {
  try {
    const raw = req.query.url;
    if (!raw || typeof raw !== 'string') {
      throw createHttpError(400, 'Missing url query parameter');
    }

    let target;
    try {
      target = decodeURIComponent(raw);
    } catch {
      throw createHttpError(400, 'Invalid url encoding');
    }

    if (!isAllowedImageUrl(target)) {
      throw createHttpError(403, 'URL not allowed');
    }

    const { upstream, contentType } = await fetchAllowedImage(target);

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (!upstream.body) {
      res.end();
      return;
    }

    let bytes = 0;
    const source = Readable.fromWeb(upstream.body);
    source.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_IMAGE_BYTES) {
        source.destroy(createHttpError(502, 'Upstream image too large'));
      }
    });
    source.on('error', (err) => {
      if (!res.headersSent) {
        next(err);
      } else {
        res.destroy(err);
      }
    });
    source.pipe(res);
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.code === 'ABORT_ERR') {
      return next(createHttpError(504, 'Upstream image request timed out'));
    }
    next(err);
  }
};

module.exports._internal = { fetchAllowedImage, MAX_REDIRECTS };
