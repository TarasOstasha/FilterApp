import { act, renderHook, waitFor } from '@testing-library/react';
import { fetchFilterSidebarData, fetchProductsFromAPI } from '../api';
import { useVolusionFilterState } from './useVolusionFilterState';

jest.mock('../api', () => ({
  fetchFilterSidebarData: jest.fn(),
  fetchProductsFromAPI: jest.fn(),
}));

const fetchFields = fetchFilterSidebarData as jest.Mock;
const fetchProducts = fetchProductsFromAPI as jest.Mock;

const FIELD_NAMES = [
  'Product Type',
  'Product Price',
  'Display Width',
  'Display Height',
  'Backlit',
];

function setCategoryUrl(search: string) {
  window.history.pushState(
    {},
    '',
    `/Trade-Show-Hanging-Banner-Displays-Signs-s/86.htm${search}`
  );
}

function renderFilterState() {
  return renderHook(() =>
    useVolusionFilterState({
      categoryId: '86',
      rangeRails: {},
    })
  );
}

describe('useVolusionFilterState URL allowlist', () => {
  beforeEach(() => {
    fetchFields.mockReset();
    fetchProducts.mockReset();
    window.scrollTo = jest.fn();
    fetchFields.mockResolvedValue({
      data: FIELD_NAMES.map((field_name) => ({ field_name })),
    });
    fetchProducts.mockResolvedValue({ data: { products: [], totalProducts: 0 } });
  });

  it('does not activate the embed for srsltid, id, foo, or utm_source', async () => {
    setCategoryUrl(
      '?srsltid=AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7&id=sajd&foo=bar&utm_source=google'
    );
    const { result } = renderFilterState();

    await waitFor(() => expect(fetchFields).toHaveBeenCalled());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.selectedFilters).toEqual({});
    expect(result.current.filtersActive).toBe(false);
    expect(result.current.searchTerms).toBe('');
    expect(fetchProducts).not.toHaveBeenCalled();
    expect(window.location.search).toContain('srsltid=AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7');
    expect(window.location.search).toContain('id=sajd');
    expect(window.location.search).toContain('foo=bar');
    expect(window.location.search).toContain('utm_source=google');
  });

  it('applies valid filters on load and keeps unknown params in the URL', async () => {
    setCategoryUrl(
      '?Product+Type=Retractable&Product+Price=0%2C50&Display+Width=10%2C20&Display+Height=5%2C8' +
        '&srsltid=abc&id=sajd&foo=bar&utm_source=google&limit=54&offset=54&sortBy=price_desc&searchTerms=banner'
    );
    const { result } = renderFilterState();

    await waitFor(() => expect(result.current.filtersActive).toBe(true));
    await waitFor(() => expect(fetchProducts).toHaveBeenCalled());

    expect(result.current.selectedFilters).toEqual({
      'Product Type': ['Retractable'],
      'Product Price': ['0,50'],
      'Display Width': ['10,20'],
      'Display Height': ['5,8'],
    });
    expect(result.current.searchTerms).toBe('banner');
    expect(result.current.sortBy).toBe('price_desc');
    expect(result.current.itemsPerPage).toBe(54);
    expect(result.current.currentPage).toBe(2);

    const params = fetchProducts.mock.calls.at(-1)[0] as URLSearchParams;
    expect(params.getAll('Product Type')).toEqual(['Retractable']);
    expect(params.get('Product Price')).toBe('0,50');
    expect(params.get('Display Width')).toBe('10,20');
    expect(params.get('Display Height')).toBe('5,8');
    expect(params.get('searchTerms')).toBe('banner');
    expect(params.has('srsltid')).toBe(false);
    expect(params.has('id')).toBe(false);
    expect(params.has('foo')).toBe(false);
    expect(params.has('utm_source')).toBe(false);

    const url = new URLSearchParams(window.location.search);
    expect(url.get('srsltid')).toBe('abc');
    expect(url.get('id')).toBe('sajd');
    expect(url.get('foo')).toBe('bar');
    expect(url.get('utm_source')).toBe('google');
    expect(url.get('Product Type')).toBe('Retractable');
  });

  it('Clear All drops filters and keeps tracking params', async () => {
    setCategoryUrl(
      '?Product+Type=Retractable&srsltid=abc&id=sajd&foo=bar&utm_source=google&searching=Y&searchTerms=banner'
    );
    const { result } = renderFilterState();

    await waitFor(() => expect(result.current.selectedFilters['Product Type']).toEqual(['Retractable']));

    act(() => {
      result.current.handleClearFilters();
    });

    await waitFor(() => expect(result.current.filtersActive).toBe(false));
    expect(result.current.selectedFilters).toEqual({});
    expect(result.current.searchTerms).toBe('');

    const url = new URLSearchParams(window.location.search);
    expect(url.get('srsltid')).toBe('abc');
    expect(url.get('id')).toBe('sajd');
    expect(url.get('foo')).toBe('bar');
    expect(url.get('utm_source')).toBe('google');
    expect(url.get('searching')).toBe('Y');
    expect(url.has('Product Type')).toBe(false);
    expect(url.has('searchTerms')).toBe(false);
    expect(url.has('limit')).toBe(false);
    expect(url.has('sortBy')).toBe(false);
  });

  it('keeps a valid URL filter when the shopper edits before the allowlist arrives', async () => {
    let resolveFields: (value: unknown) => void = () => {};
    const fieldsPromise = new Promise((resolve) => {
      resolveFields = resolve;
    });
    fetchFields.mockReturnValue(fieldsPromise);
    setCategoryUrl('?Product+Type=Retractable&srsltid=abc&id=sajd&foo=bar&utm_source=google');
    const { result } = renderFilterState();

    expect(result.current.filtersActive).toBe(false);
    expect(result.current.selectedFilters).toEqual({});

    act(() => {
      result.current.handleFilterChange({ field: 'Backlit', value: 'Yes' });
    });

    await act(async () => {
      resolveFields({
        data: FIELD_NAMES.map((field_name) => ({ field_name })),
      });
      await fieldsPromise;
    });

    await waitFor(() =>
      expect(result.current.selectedFilters).toEqual({
        'Product Type': ['Retractable'],
        Backlit: ['Yes'],
      })
    );
    expect(result.current.filtersActive).toBe(true);

    const url = new URLSearchParams(window.location.search);
    expect(url.get('Product Type')).toBe('Retractable');
    expect(url.getAll('Backlit')).toEqual(['Yes']);
    expect(url.get('srsltid')).toBe('abc');
    expect(url.get('id')).toBe('sajd');
    expect(url.get('foo')).toBe('bar');
    expect(url.get('utm_source')).toBe('google');
  });

  it('Clear All before the allowlist loads still drops the filter and keeps tracking params', async () => {
    let resolveFields: (value: unknown) => void = () => {};
    const fieldsPromise = new Promise((resolve) => {
      resolveFields = resolve;
    });
    fetchFields.mockReturnValue(fieldsPromise);
    setCategoryUrl('?Product+Type=Retractable&srsltid=abc&id=sajd&searching=Y');
    const { result } = renderFilterState();

    expect(result.current.filtersActive).toBe(false);

    act(() => {
      result.current.handleClearFilters();
    });

    await act(async () => {
      resolveFields({
        data: FIELD_NAMES.map((field_name) => ({ field_name })),
      });
      await fieldsPromise;
    });

    await waitFor(() =>
      expect(new URLSearchParams(window.location.search).has('Product Type')).toBe(false)
    );
    expect(result.current.filtersActive).toBe(false);
    expect(fetchProducts).not.toHaveBeenCalled();

    const url = new URLSearchParams(window.location.search);
    expect(url.has('Product Type')).toBe(false);
    expect(url.get('srsltid')).toBe('abc');
    expect(url.get('id')).toBe('sajd');
    expect(url.get('searching')).toBe('Y');
  });
});
