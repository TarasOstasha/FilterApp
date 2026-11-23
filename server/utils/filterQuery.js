/** Query keys that are pagination/sort/category/search, not product filters. */
const META_QUERY_KEYS = new Set(['limit', 'offset', 'sortBy', 'catId', 'searchTerms']);

/** Strip meta keys; return only filter field entries from req.query. */
function extractFiltersFromQuery(query) {
  const filters = {};
  for (const [key, raw] of Object.entries(query || {})) {
    if (META_QUERY_KEYS.has(key)) continue;
    if (raw == null || raw === '') continue;
    filters[key] = raw;
  }
  return filters;
}

/**
 * Split searchTerms into words (same rules as legacy mega filter).
 * @param {unknown} searchTerms
 * @returns {string[]}
 */
function parseSearchWords(searchTerms) {
  if (searchTerms == null || searchTerms === '') return [];
  const raw = Array.isArray(searchTerms) ? searchTerms.join(' ') : String(searchTerms);
  return raw.split(' ').filter(Boolean);
}

/**
 * Append multi-word AND search on product_name / product_code (ILIKE).
 * Mutates replacements; returns updated whereClauses string.
 * @param {string} whereClauses
 * @param {Record<string, unknown>} replacements
 * @param {unknown} searchTerms
 * @param {string} [tableAlias='p']
 * @returns {string}
 */
function appendSearchTermsSql(whereClauses, replacements, searchTerms, tableAlias = 'p') {
  const words = parseSearchWords(searchTerms);
  let clauses = whereClauses;
  words.forEach((word, index) => {
    const key = `searchWord${index}`;
    replacements[key] = `%${word}%`;
    clauses += ` AND (${tableAlias}.product_name ILIKE :${key} OR ${tableAlias}.product_code ILIKE :${key})`;
  });
  return clauses;
}

/**
 * Parse checkbox filter values from req.query without splitting on commas.
 * - "Banner Stand,Retractable" => ["Banner Stand,Retractable"]
 * - ["Banner Stand", "Retractable"] => ["Banner Stand", "Retractable"]
 */
function parseCheckboxFilterValues(rawValue) {
  if (rawValue == null || rawValue === '') return [];
  if (Array.isArray(rawValue)) {
    return rawValue.map((v) => String(v).trim()).filter(Boolean);
  }
  const trimmed = String(rawValue).trim();
  return trimmed ? [trimmed] : [];
}

/** One JOIN per selected checkbox value — product must match every value (AND). */
function singleCheckboxFilterJoinSql(alias, fieldId, replacementKey) {
  return `
    JOIN product_filters ${alias}
      ON ${alias}.product_id = p.id
     AND ${alias}.filter_field_id = ${fieldId}
     AND ${alias}.filter_value = :${replacementKey}
  `;
}

/** Append one JOIN per value; returns updated joinClauses and next join index. */
function appendCheckboxFilterJoins(joinClauses, replacements, fieldId, values, joinIndex) {
  let clauses = joinClauses;
  let idx = joinIndex;
  for (const val of values) {
    const repKey = `checkVal${idx}`;
    replacements[repKey] = val;
    clauses += singleCheckboxFilterJoinSql(`pf_check${idx}`, fieldId, repKey);
    idx += 1;
  }
  return { joinClauses: clauses, joinIndex: idx };
}

/** Open upper bound for "min," style ranges (keeps SQL BETWEEN bindable). */
const OPEN_MAX_PRICE = Number.MAX_SAFE_INTEGER;

/**
 * Parse "Product Price" query value into numeric min/max for SQL BETWEEN.
 * - "min,max" — both bounds
 * - "min" only — min and max both set to min (avoids missing :maxPrice)
 * - ",max" — min 0, max bound (prices are non-negative)
 * - "min," — min bound, open max (unbounded high)
 * - malformed / non-finite → null (skip filter)
 * @returns {{ minPrice: number, maxPrice: number } | null}
 */
function parseProductPriceRange(rawValue) {
  if (rawValue == null || rawValue === '') return null;

  const segments = String(rawValue).split(',');
  // Strict: reject parseFloat partials like "500abc" → 500
  const STRICT_NUMBER = /^-?\d+(\.\d+)?$/;
  const parseSeg = (s, { emptyAs } = {}) => {
    const trimmed = String(s ?? '').trim();
    if (trimmed === '') return emptyAs;
    if (!STRICT_NUMBER.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  if (segments.length === 1) {
    const v = parseSeg(segments[0]);
    if (v == null) return null;
    return { minPrice: v, maxPrice: v };
  }

  const minRaw = String(segments[0] ?? '').trim();
  const maxRaw = String(segments[1] ?? '').trim();

  const minPrice = parseSeg(segments[0], { emptyAs: 0 });
  const maxPrice = parseSeg(segments[1], {
    emptyAs: minRaw !== '' && maxRaw === '' ? OPEN_MAX_PRICE : 0,
  });

  if (minPrice == null || maxPrice == null) return null;
  if (minPrice > maxPrice) return null;

  return { minPrice, maxPrice };
}

/** Fail fast when SQL placeholders lack bound values (Sequelize throws opaque errors otherwise). */
function assertSqlReplacements(sql, replacements) {
  const names = new Set();
  // Exclude PostgreSQL casts (::numeric) — only match bind params like :minPrice
  const re = /(?<![:\w]):([a-zA-Z_][a-zA-Z0-9_]*)/g;
  let match;
  while ((match = re.exec(sql)) !== null) {
    names.add(match[1]);
  }
  for (const name of names) {
    if (!Object.prototype.hasOwnProperty.call(replacements, name) || replacements[name] === undefined) {
      throw new Error(`SQL references :${name} but replacements.${name} is missing`);
    }
  }
}

/** Distinct checkbox option values — filter_value is stored as a single exact string. */
const DISTINCT_FILTER_VALUE_SQL = `
  SELECT DISTINCT TRIM(pf.filter_value) AS val
  FROM product_filters pf
  JOIN base_products bp ON bp.id = pf.product_id
  WHERE pf.filter_field_id = :fieldId
    AND TRIM(pf.filter_value) <> ''
  ORDER BY val;
`;

/**
 * Build JOIN/WHERE fragments for active filters.
 * @param {object} opts
 * @param {Record<string, unknown>} opts.filters - field name -> raw query value
 * @param {Array<{id:number, field_name:string, field_type:string}>} opts.allFilterFields
 * @param {Record<string, number>} opts.fieldIdMap
 * @param {string} [opts.excludeFieldName] - omit this field from joins (legacy; prefer applying all filters for facet scope)
 */
function buildFilterJoins({ filters, allFilterFields, fieldIdMap, excludeFieldName }) {
  let joinClauses = '';
  let whereClauses = '';
  const replacements = {};
  let joinIndex = 0;

  for (const [fieldName, rawValue] of Object.entries(filters)) {
    if (fieldName === excludeFieldName) continue;

    if (fieldName === 'Product Price') {
      const parsed = parseProductPriceRange(rawValue);
      if (!parsed) continue;

      whereClauses += `
        AND p.product_price BETWEEN :minPrice AND :maxPrice
      `;
      replacements.minPrice = parsed.minPrice;
      replacements.maxPrice = parsed.maxPrice;
      continue;
    }

    if (!fieldIdMap[fieldName]) continue;
    const fieldId = fieldIdMap[fieldName];
    const fieldDef = allFilterFields.find((f) => f.field_name === fieldName);
    if (!fieldDef) continue;

    if (fieldDef.field_type === 'checkbox') {
      const values = parseCheckboxFilterValues(rawValue);
      if (!values.length) continue;

      const appended = appendCheckboxFilterJoins(
        joinClauses,
        replacements,
        fieldId,
        values,
        joinIndex
      );
      joinClauses = appended.joinClauses;
      joinIndex = appended.joinIndex;
    } else if (fieldDef.field_type === 'range') {
      const parsed = parseProductPriceRange(rawValue);
      if (!parsed) continue;
      const alias = `pf_range${joinIndex}`;

      joinClauses += `
        JOIN product_filters ${alias}
          ON ${alias}.product_id = p.id
         AND ${alias}.filter_field_id = ${fieldId}
      `;

      whereClauses += `
        AND CAST(regexp_replace(${alias}.filter_value, '[^0-9\\.]', '', 'g') AS FLOAT)
            BETWEEN :min${joinIndex} AND :max${joinIndex}
      `;

      replacements[`min${joinIndex}`] = parsed.minPrice;
      replacements[`max${joinIndex}`] = parsed.maxPrice;
      joinIndex++;
    }
  }

  return { joinClauses, whereClauses, replacements, joinIndex };
}

module.exports = {
  META_QUERY_KEYS,
  extractFiltersFromQuery,
  parseSearchWords,
  appendSearchTermsSql,
  parseCheckboxFilterValues,
  parseProductPriceRange,
  OPEN_MAX_PRICE,
  assertSqlReplacements,
  singleCheckboxFilterJoinSql,
  appendCheckboxFilterJoins,
  DISTINCT_FILTER_VALUE_SQL,
  buildFilterJoins,
};
