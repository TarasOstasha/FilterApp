const { DEFAULT_RESULTS } = require('./constants');

const DEFAULT_LIMIT = DEFAULT_RESULTS; // 27
const MAX_LIMIT = 270;

/**
 * Safely parse limit/offset from query. Negatives and NaN are normalized.
 * @returns {{ limit: number, offset: number }}
 */
function parsePagination(query = {}) {
  let limit = parseInt(query.limit, 10);
  if (!Number.isFinite(limit) || limit < 1) {
    limit = DEFAULT_LIMIT;
  } else if (limit > MAX_LIMIT) {
    limit = MAX_LIMIT;
  }

  let offset = parseInt(query.offset, 10);
  if (!Number.isFinite(offset) || offset < 0) {
    offset = 0;
  }

  return { limit, offset };
}

module.exports = {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  parsePagination,
};
