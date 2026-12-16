import { normalizeDimensionFilterValue } from './dimensionUnits';

export const URL_META_KEYS = new Set([
  'limit',
  'offset',
  'sortBy',
  'catId',
  'searchTerms',
  // Volusion Refine() query keys — not sidebar filters
  'searching',
  'cat',
  'show',
]);

/** Debounce for committing product search terms into shared filter queries. */
export const SEARCH_COMMIT_DEBOUNCE_MS = 400;

export interface SidebarFilterField {
  id: number;
  field_name: string;
  field_type: 'checkbox' | 'range';
  allowed_values: unknown;
  sort_order: number;
}

/** Sort by sort_order and reassign 0..n-1 so sidebar order stays stable when filtering. */
export function normalizeFilterFieldsOrder<T extends SidebarFilterField>(
  fields: T[]
): T[] {
  return [...fields]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((f, i) => ({ ...f, sort_order: i }));
}

/**
 * Keep currently selected checkbox values visible (removable) even when the
 * dynamic facet API omits them for the current product set.
 */
export function mergeSelectedCheckboxFacets<T extends SidebarFilterField>(
  fields: T[],
  selectedFilters: Record<string, string[] | undefined>
): T[] {
  return fields.map((field) => {
    if (field.field_type !== 'checkbox') return field;
    const selected = (selectedFilters[field.field_name] || []).filter(Boolean);
    if (!selected.length) return field;
    const current = Array.isArray(field.allowed_values)
      ? (field.allowed_values as string[])
      : [];
    const merged = [...current];
    for (const val of selected) {
      if (!merged.includes(val)) merged.push(val);
    }
    if (merged.length === current.length) return field;
    return { ...field, allowed_values: merged };
  });
}
export const RANGE_FILTER_KEYS = ['Product Price', 'Display Width', 'Display Height'];

const DIMENSION_RANGE_KEYS = new Set(['Display Width', 'Display Height']);

/** Normalize dimension inch pairs for URL/API; leave price and other filters untouched. */
function serializeFilterValue(key: string, value: string): string {
  if (!DIMENSION_RANGE_KEYS.has(key)) return value;
  return normalizeDimensionFilterValue(value);
}

/** Append each selected value as its own query param (commas stay inside one value). */
export function appendFilterValues(
  params: URLSearchParams,
  key: string,
  values: string[]
): void {
  values.forEach((v) => params.append(key, serializeFilterValue(key, v)));
}

/** Build axios/query object: checkbox fields as string[], range fields as single "min,max" string. */
export function filtersToQueryParams(
  filters: Record<string, string[] | undefined>
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [key, values] of Object.entries(filters)) {
    if (!values?.length) continue;
    if (RANGE_FILTER_KEYS.includes(key)) {
      out[key] = serializeFilterValue(key, values[0]);
    } else {
      out[key] = values;
    }
  }
  return out;
}

/** Parse filter fields from location.search — never split checkbox values on commas. */
export function parseFiltersFromSearch(search: string): {
  limit: number;
  offset: number;
  sortBy: string;
  searchTerms: string;
  filters: Record<string, string[]>;
} {
  const sp = new URLSearchParams(search);

  const urlLimit = Number(sp.get('limit'));
  const urlOffset = Number(sp.get('offset'));
  const limit = Number.isFinite(urlLimit) && urlLimit > 0 ? urlLimit : 27;
  const offset = Number.isFinite(urlOffset) && urlOffset >= 0 ? urlOffset : 0;

  const sortBy = sp.get('sortBy') || 'most_popular';
  const searchTerms = (sp.get('searchTerms') || '').trim();

  const filters: Record<string, string[]> = {};
  for (const rawKey of Array.from(sp.keys())) {
    if (URL_META_KEYS.has(rawKey)) continue;
    const decodedKey = decodeURIComponent(rawKey).replace(/\+/g, ' ');
    const values = sp.getAll(rawKey);
    if (RANGE_FILTER_KEYS.includes(decodedKey)) {
      const raw = values.length ? values[0] : '';
      filters[decodedKey] = raw
        ? [serializeFilterValue(decodedKey, raw)]
        : [];
    } else {
      filters[decodedKey] = values;
    }
  }

  return { limit, offset, sortBy, searchTerms, filters };
}

/** Query keys this app rewrites. Every other key stays on the URL. */
export const OWNED_QUERY_KEYS = new Set([
  'limit',
  'offset',
  'sortBy',
  'catId',
  'searchTerms',
]);

export function decodeQueryKey(rawKey: string): string {
  try {
    return decodeURIComponent(rawKey).replace(/\+/g, ' ');
  } catch {
    return rawKey.replace(/\+/g, ' ');
  }
}

/** Keep candidate URL params whose names are registered sidebar fields. */
export function selectRegisteredFilters(
  filters: Record<string, string[] | undefined>,
  registeredFieldNames: ReadonlySet<string>
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, values] of Object.entries(filters)) {
    if (!registeredFieldNames.has(key)) continue;
    const kept = (values ?? []).filter((value) => value != null && String(value) !== '');
    if (kept.length) out[key] = kept;
  }
  return out;
}

/**
 * URL candidates stay out of selectedFilters until the field allowlist loads,
 * so unknown params cannot activate the embed. A user edit during that wait
 * wins on the same field and is merged with still-pending registered URL filters.
 */
export function commitUrlFilters(options: {
  urlFilters: Record<string, string[] | undefined>;
  selectedFilters: Record<string, string[] | undefined>;
  registeredFieldNames: ReadonlySet<string> | null;
  userEdited: boolean;
}): Record<string, string[]> {
  const { urlFilters, selectedFilters, registeredFieldNames, userEdited } = options;
  if (!registeredFieldNames) {
    if (!userEdited) return {};
    const pendingUser: Record<string, string[]> = {};
    for (const [key, values] of Object.entries(selectedFilters)) {
      const kept = (values ?? []).filter((value) => value != null && String(value) !== '');
      if (kept.length) pendingUser[key] = kept;
    }
    return pendingUser;
  }

  const fromUrl = selectRegisteredFilters(urlFilters, registeredFieldNames);
  if (!userEdited) return fromUrl;
  return {
    ...fromUrl,
    ...selectRegisteredFilters(selectedFilters, registeredFieldNames),
  };
}

/** After the URL allowlist has already been applied, only keep registered keys. */
export function resolveFiltersOnRegistry(options: {
  urlFilters: Record<string, string[] | undefined>;
  selectedFilters: Record<string, string[] | undefined>;
  registeredFieldNames: ReadonlySet<string>;
  userEdited: boolean;
  urlAlreadyApplied: boolean;
}): Record<string, string[]> {
  if (options.urlAlreadyApplied) {
    return selectRegisteredFilters(options.selectedFilters, options.registeredFieldNames);
  }
  return commitUrlFilters(options);
}

export type ManagedSearchUpdate = {
  limit?: number;
  offset?: number;
  sortBy?: string;
  searchTerms?: string;
  /** undefined leaves catId untouched. null or '' removes it. */
  catId?: string | null;
  filters?: Record<string, string[] | undefined>;
  registeredFieldNames?: ReadonlySet<string> | null;
  /** Remove owned meta and registered filters without writing replacements. */
  dropManaged?: boolean;
};

function deleteQueryKey(params: URLSearchParams, name: string): void {
  const decodedTarget = decodeQueryKey(name);
  for (const key of Array.from(params.keys())) {
    if (key === name || decodeQueryKey(key) === decodedTarget) {
      params.delete(key);
    }
  }
}

/**
 * Rewrite owned pagination/search/filter keys on top of the current query.
 * Tracking and other unrelated keys (srsltid, utm_*, id, foo, Volusion searching/cat/show) stay.
 */
export function syncManagedSearchParams(
  currentSearch: string,
  update: ManagedSearchUpdate
): URLSearchParams {
  const raw = currentSearch.startsWith('?') ? currentSearch.slice(1) : currentSearch;
  const params = new URLSearchParams(raw);

  if (update.dropManaged) {
    OWNED_QUERY_KEYS.forEach((key) => deleteQueryKey(params, key));
    update.registeredFieldNames?.forEach((name) => deleteQueryKey(params, name));
    return params;
  }

  if (update.limit !== undefined) deleteQueryKey(params, 'limit');
  if (update.offset !== undefined) deleteQueryKey(params, 'offset');
  if (update.sortBy !== undefined) deleteQueryKey(params, 'sortBy');
  if (update.searchTerms !== undefined) deleteQueryKey(params, 'searchTerms');
  if (update.catId !== undefined) deleteQueryKey(params, 'catId');

  if (update.registeredFieldNames) {
    update.registeredFieldNames.forEach((name) => deleteQueryKey(params, name));
  } else if (update.filters) {
    for (const key of Object.keys(update.filters)) deleteQueryKey(params, key);
  }

  if (typeof update.limit === 'number') params.set('limit', String(update.limit));
  if (typeof update.offset === 'number') params.set('offset', String(update.offset));
  if (typeof update.sortBy === 'string') params.set('sortBy', update.sortBy);

  if (update.searchTerms !== undefined) {
    const term = update.searchTerms.trim();
    if (term) params.set('searchTerms', term);
  }

  if (typeof update.catId === 'string' && update.catId) {
    params.set('catId', update.catId);
  }

  if (update.filters) {
    for (const [key, values] of Object.entries(update.filters)) {
      if (update.registeredFieldNames && !update.registeredFieldNames.has(key)) continue;
      if (values?.length) appendFilterValues(params, key, values);
    }
  }

  return params;
}

/** Build URLSearchParams for product/filter API calls from selectedFilters. */
export function buildProductQueryParams(options: {
  limit: number;
  offset: number;
  sortBy: string;
  filters: Record<string, string[]>;
  searchTerms?: string;
}): URLSearchParams {
  const qp = new URLSearchParams();
  qp.set('limit', String(options.limit));
  qp.set('offset', String(options.offset));
  qp.set('sortBy', options.sortBy);
  const term = (options.searchTerms || '').trim();
  if (term) qp.set('searchTerms', term);
  Object.entries(options.filters).forEach(([key, values]) => {
    if (values?.length) appendFilterValues(qp, key, values);
  });
  return qp;
}

/** Merge committed searchTerms into sidebar/range API params (meta, not a filter field). */
export function withSearchTermsParam(
  params: Record<string, string | string[]>,
  searchTerms?: string
): Record<string, string | string[]> {
  const term = (searchTerms || '').trim();
  if (!term) return params;
  return { ...params, searchTerms: term };
}

/**
 * Params for GET /dynamic-filters — same filter scope as /products
 * (includes Display Width, Display Height, Product Price when active).
 * Does not include catId (caller passes separately).
 */
export function buildDynamicFacetParams(
  filters: Record<string, string[] | undefined>,
  searchTerms?: string
): Record<string, string | string[]> {
  return withSearchTermsParam(filtersToQueryParams(filters), searchTerms);
}

/**
 * Clear All: empty filters + search, page 1. Category stays on pathname (not in query).
 * Search-only clear should use searchTerms: '' while keeping filters.
 */
export function buildClearAllQueryParams(options?: {
  limit?: number;
  sortBy?: string;
}): URLSearchParams {
  return buildProductQueryParams({
    limit: options?.limit ?? 27,
    offset: 0,
    sortBy: options?.sortBy ?? 'most_popular',
    filters: {},
    searchTerms: '',
  });
}
