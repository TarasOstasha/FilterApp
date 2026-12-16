import {
  URL_META_KEYS,
  SEARCH_COMMIT_DEBOUNCE_MS,
  parseFiltersFromSearch,
  buildProductQueryParams,
  withSearchTermsParam,
  mergeSelectedCheckboxFacets,
  buildClearAllQueryParams,
  buildDynamicFacetParams,
  SidebarFilterField,
  commitUrlFilters,
  resolveFiltersOnRegistry,
  syncManagedSearchParams,
} from './filterParams';

describe('filterParams — searchTerms', () => {
  it('treats searchTerms as URL meta, not a sidebar filter field', () => {
    expect(URL_META_KEYS.has('searchTerms')).toBe(true);
    const parsed = parseFiltersFromSearch(
      '?searchTerms=banner+stand&Product+Type=Retractable&limit=27&offset=0&sortBy=most_popular'
    );
    expect(parsed.searchTerms).toBe('banner stand');
    expect(parsed.filters).toEqual({ 'Product Type': ['Retractable'] });
    expect(parsed.filters).not.toHaveProperty('searchTerms');
  });

  it('uses 400ms search commit debounce', () => {
    expect(SEARCH_COMMIT_DEBOUNCE_MS).toBe(400);
  });

  it('includes searchTerms in product query params when non-empty', () => {
    const qp = buildProductQueryParams({
      limit: 27,
      offset: 0,
      sortBy: 'price_asc',
      filters: { 'Product Type': ['Retractable'] },
      searchTerms: '  banner  ',
    });
    expect(qp.get('searchTerms')).toBe('banner');
    expect(qp.getAll('Product Type')).toEqual(['Retractable']);
    expect(qp.get('limit')).toBe('27');
  });

  it('omits searchTerms when empty', () => {
    const qp = buildProductQueryParams({
      limit: 27,
      offset: 0,
      sortBy: 'most_popular',
      filters: {},
      searchTerms: '   ',
    });
    expect(qp.has('searchTerms')).toBe(false);
  });

  it('merges searchTerms into sidebar/range params without mutating filters', () => {
    const base = { 'Product Type': 'Retractable' };
    expect(withSearchTermsParam(base, 'foo')).toEqual({
      'Product Type': 'Retractable',
      searchTerms: 'foo',
    });
    expect(base).toEqual({ 'Product Type': 'Retractable' });
    expect(withSearchTermsParam(base, '')).toBe(base);
  });

  it('preserves filters when clearing search from URL parse', () => {
    const withSearch = parseFiltersFromSearch(
      '?searchTerms=xyz&Brand=Acme&limit=27'
    );
    expect(withSearch.searchTerms).toBe('xyz');
    expect(withSearch.filters.Brand).toEqual(['Acme']);

    const cleared = parseFiltersFromSearch('?Brand=Acme&limit=27');
    expect(cleared.searchTerms).toBe('');
    expect(cleared.filters.Brand).toEqual(['Acme']);
  });

  it('merges selected checkbox values missing from dynamic facets', () => {
    const fields: SidebarFilterField[] = [
      {
        id: 1,
        field_name: 'Product Type',
        field_type: 'checkbox',
        allowed_values: ['Backdrop'],
        sort_order: 0,
      },
    ];
    const merged = mergeSelectedCheckboxFacets(fields, {
      'Product Type': ['Backdrop', 'Orphan Type'],
    });
    expect(merged[0].allowed_values).toEqual(['Backdrop', 'Orphan Type']);
  });

  it('Clear All drops searchTerms and filters (page 1)', () => {
    const cleared = buildClearAllQueryParams({ limit: 27, sortBy: 'most_popular' });
    expect(cleared.has('searchTerms')).toBe(false);
    expect(cleared.get('offset')).toBe('0');
    expect(cleared.get('limit')).toBe('27');
    expect(cleared.get('sortBy')).toBe('most_popular');
    expect(cleared.has('Product Type')).toBe(false);
    expect(cleared.has('Product Price')).toBe(false);

    const parsed = parseFiltersFromSearch(`?${cleared.toString()}`);
    expect(parsed.searchTerms).toBe('');
    expect(parsed.filters).toEqual({});
    expect(parsed.offset).toBe(0);
  });

  it('clearing search only keeps other filters in URL parse', () => {
    const qp = buildProductQueryParams({
      limit: 27,
      offset: 0,
      sortBy: 'most_popular',
      filters: { 'Product Type': ['Backdrop'], 'Product Price': ['0,50'] },
      searchTerms: '',
    });
    expect(qp.has('searchTerms')).toBe(false);
    expect(qp.getAll('Product Type')).toEqual(['Backdrop']);
    expect(qp.get('Product Price')).toBe('0,50');
  });

  it('dynamic-filters params include Display Width/Height (same scope as /products)', () => {
    const params = buildDynamicFacetParams(
      {
        'Display Width': ['71.88,360'],
        'Display Height': ['84,96'],
        'Product Price': ['0,5000'],
      },
      'embrace'
    );
    expect(params.searchTerms).toBe('embrace');
    expect(params['Display Width']).toBe('71.88,360');
    expect(params['Display Height']).toBe('84,96');
    expect(params['Product Price']).toBe('0,5000');
  });

  it('mergeSelectedCheckboxFacets still preserves selected Product Type after dimension scope', () => {
    const fields: SidebarFilterField[] = [
      {
        id: 1,
        field_name: 'Product Type',
        field_type: 'checkbox',
        allowed_values: ['Backdrop', 'Trade Show Booth'],
        sort_order: 0,
      },
    ];
    const merged = mergeSelectedCheckboxFacets(fields, {
      'Product Type': ['Banner Stand'],
    });
    expect(merged[0].allowed_values).toEqual([
      'Backdrop',
      'Trade Show Booth',
      'Banner Stand',
    ]);
  });
});

const REGISTERED = new Set([
  'Product Type',
  'Product Price',
  'Display Width',
  'Display Height',
  'Backlit',
]);

const TRACKING_SEARCH =
  '?srsltid=AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7&id=sajd&foo=bar&utm_source=google';

describe('filterParams — registered URL allowlist', () => {
  it('drops srsltid, id, foo, and utm_source until they are registered fields', () => {
    const parsed = parseFiltersFromSearch(
      `${TRACKING_SEARCH}&Product+Type=Hanging+Sign&limit=27&offset=0&sortBy=most_popular`
    );
    expect(parsed.filters).toMatchObject({
      srsltid: ['AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7'],
      id: ['sajd'],
      foo: ['bar'],
      utm_source: ['google'],
      'Product Type': ['Hanging Sign'],
    });

    expect(
      commitUrlFilters({
        urlFilters: parsed.filters,
        selectedFilters: {},
        registeredFieldNames: null,
        userEdited: false,
      })
    ).toEqual({});

    expect(
      commitUrlFilters({
        urlFilters: parsed.filters,
        selectedFilters: {},
        registeredFieldNames: REGISTERED,
        userEdited: false,
      })
    ).toEqual({ 'Product Type': ['Hanging Sign'] });
  });

  it('keeps a user edit made before the allowlist arrives and still applies other URL filters', () => {
    const committed = commitUrlFilters({
      urlFilters: {
        'Product Type': ['Retractable'],
        srsltid: ['abc'],
        id: ['sajd'],
      },
      selectedFilters: { Backlit: ['Yes'] },
      registeredFieldNames: REGISTERED,
      userEdited: true,
    });
    expect(committed).toEqual({
      'Product Type': ['Retractable'],
      Backlit: ['Yes'],
    });
  });

  it('does not restore URL filters after they were already applied or cleared', () => {
    expect(
      resolveFiltersOnRegistry({
        urlFilters: { 'Product Type': ['Retractable'], foo: ['bar'] },
        selectedFilters: {},
        registeredFieldNames: REGISTERED,
        userEdited: true,
        urlAlreadyApplied: true,
      })
    ).toEqual({});
  });

  it('refreshes valid checkbox, price, and dimension filters and ignores tracking params', () => {
    const parsed = parseFiltersFromSearch(
      '?Product+Type=Retractable&Product+Price=0%2C50&Display+Width=10%2C20&Display+Height=5%2C8' +
        '&srsltid=abc&id=sajd&foo=bar&utm_source=newsletter&limit=54&offset=54&sortBy=price_desc&searchTerms=banner'
    );
    expect(parsed.limit).toBe(54);
    expect(parsed.offset).toBe(54);
    expect(parsed.sortBy).toBe('price_desc');
    expect(parsed.searchTerms).toBe('banner');
    expect(
      commitUrlFilters({
        urlFilters: parsed.filters,
        selectedFilters: {},
        registeredFieldNames: REGISTERED,
        userEdited: false,
      })
    ).toEqual({
      'Product Type': ['Retractable'],
      'Product Price': ['0,50'],
      'Display Width': ['10,20'],
      'Display Height': ['5,8'],
    });
  });

  it('preserves unrelated params while writing valid filters', () => {
    const synced = syncManagedSearchParams(
      `${TRACKING_SEARCH}&searching=Y&cat=86&show=27`,
      {
        limit: 27,
        offset: 0,
        sortBy: 'most_popular',
        searchTerms: 'banner',
        catId: null,
        filters: {
          'Product Type': ['Hanging Sign'],
          'Product Price': ['0,50'],
          'Display Width': ['10,20'],
          'Display Height': ['5,8'],
        },
        registeredFieldNames: REGISTERED,
      }
    );
    expect(synced.get('srsltid')).toBe(
      'AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7'
    );
    expect(synced.get('id')).toBe('sajd');
    expect(synced.get('foo')).toBe('bar');
    expect(synced.get('utm_source')).toBe('google');
    expect(synced.get('searching')).toBe('Y');
    expect(synced.get('cat')).toBe('86');
    expect(synced.get('show')).toBe('27');
    expect(synced.get('searchTerms')).toBe('banner');
    expect(synced.get('sortBy')).toBe('most_popular');
    expect(synced.getAll('Product Type')).toEqual(['Hanging Sign']);
    expect(synced.get('Product Price')).toBe('0,50');
    expect(synced.get('Display Width')).toBe('10,20');
    expect(synced.get('Display Height')).toBe('5,8');
    expect(synced.has('catId')).toBe(false);
  });

  it('does not drop unconfirmed filter keys or tracking params before the allowlist loads', () => {
    const synced = syncManagedSearchParams(
      '?Product+Type=Retractable&srsltid=abc&id=sajd&foo=bar&utm_source=google',
      {
        limit: 27,
        offset: 0,
        sortBy: 'price_asc',
        searchTerms: '',
        filters: {},
        registeredFieldNames: null,
      }
    );
    expect(synced.get('Product Type')).toBe('Retractable');
    expect(synced.get('srsltid')).toBe('abc');
    expect(synced.get('id')).toBe('sajd');
    expect(synced.get('foo')).toBe('bar');
    expect(synced.get('utm_source')).toBe('google');
    expect(synced.get('sortBy')).toBe('price_asc');
    expect(synced.has('searchTerms')).toBe(false);
  });

  it('Clear All removes owned filters and keeps tracking params', () => {
    const current =
      `${TRACKING_SEARCH}&Product+Type=Retractable&Product+Price=0%2C50` +
      '&Display+Width=10%2C20&Display+Height=5%2C8&searchTerms=banner&limit=54&offset=27' +
      '&sortBy=price_asc&searching=Y&cat=86&show=27';

    const embedCleared = syncManagedSearchParams(current, {
      dropManaged: true,
      registeredFieldNames: REGISTERED,
    });
    expect(embedCleared.get('srsltid')).toBe(
      'AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7'
    );
    expect(embedCleared.get('id')).toBe('sajd');
    expect(embedCleared.get('foo')).toBe('bar');
    expect(embedCleared.get('utm_source')).toBe('google');
    expect(embedCleared.get('searching')).toBe('Y');
    expect(embedCleared.get('cat')).toBe('86');
    expect(embedCleared.get('show')).toBe('27');
    expect(embedCleared.has('Product Type')).toBe(false);
    expect(embedCleared.has('Product Price')).toBe(false);
    expect(embedCleared.has('Display Width')).toBe(false);
    expect(embedCleared.has('Display Height')).toBe(false);
    expect(embedCleared.has('searchTerms')).toBe(false);
    expect(embedCleared.has('limit')).toBe(false);
    expect(embedCleared.has('offset')).toBe(false);
    expect(embedCleared.has('sortBy')).toBe(false);

    const homeCleared = syncManagedSearchParams(current, {
      limit: 27,
      offset: 0,
      sortBy: 'most_popular',
      searchTerms: '',
      catId: '86',
      filters: {},
      registeredFieldNames: REGISTERED,
    });
    expect(homeCleared.get('srsltid')).toBe(
      'AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7'
    );
    expect(homeCleared.get('id')).toBe('sajd');
    expect(homeCleared.get('foo')).toBe('bar');
    expect(homeCleared.get('utm_source')).toBe('google');
    expect(homeCleared.has('Product Type')).toBe(false);
    expect(homeCleared.has('searchTerms')).toBe(false);
    expect(homeCleared.get('limit')).toBe('27');
    expect(homeCleared.get('offset')).toBe('0');
    expect(homeCleared.get('sortBy')).toBe('most_popular');
    expect(homeCleared.get('catId')).toBe('86');
    expect(homeCleared.get('searching')).toBe('Y');
  });
});
