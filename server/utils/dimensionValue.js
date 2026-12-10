const DIMENSION_FIELD_NAMES = new Set(['Display Width', 'Display Height']);

const POSITIVE_INTEGER_DIMENSION = /^[1-9][0-9]*$/;

function isDimensionFieldName(name) {
  return DIMENSION_FIELD_NAMES.has(String(name || '').trim());
}

/**
 * Strict positive integer dimension in inches.
 * Trims surrounding whitespace. Does not round or accept decimals.
 * @param {unknown} raw
 * @returns {{ ok: true, value: string } | { ok: false, value: string, reason: string }}
 */
function validatePositiveIntegerDimension(raw) {
  const value = String(raw ?? '').trim();
  const reason = `Dimension "${value}" must be a positive integer in inches.`;

  if (!POSITIVE_INTEGER_DIMENSION.test(value)) {
    return { ok: false, value, reason };
  }

  const numeric = Number(value);
  if (!Number.isSafeInteger(numeric) || numeric <= 0) {
    return { ok: false, value, reason };
  }

  return { ok: true, value };
}

/**
 * products.csv stores one dimension value per row.
 * Comma-separated values and decimals are rejected.
 * @param {unknown} raw
 */
function validateProductsCsvDimensionValue(raw) {
  const value = String(raw ?? '').trim();
  if (value.includes(',')) {
    return {
      ok: false,
      value,
      reason: `Dimension "${value}" must be one positive integer in inches.`,
    };
  }
  return validatePositiveIntegerDimension(value);
}

/**
 * Allow an unchanged historical value to be saved as-is.
 * Any changed value must pass positive integer validation.
 * @param {unknown} nextValue
 * @param {unknown} currentValue
 */
function isUnchangedHistoricalDimension(nextValue, currentValue) {
  const next = String(nextValue ?? '').trim();
  const current = String(currentValue ?? '').trim();
  return current !== '' && next === current;
}

module.exports = {
  DIMENSION_FIELD_NAMES,
  isDimensionFieldName,
  validatePositiveIntegerDimension,
  validateProductsCsvDimensionValue,
  isUnchangedHistoricalDimension,
};
