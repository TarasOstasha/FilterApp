import { act, render, screen, waitFor } from '@testing-library/react';
import { fetchFilterSidebarData, fetchProductsFromAPI } from '../../api';
import Home from './Home';

jest.mock('../../api', () => ({
  fetchFilterSidebarData: jest.fn(),
  fetchProductsFromAPI: jest.fn(),
}));

jest.mock('../../components/FilterSidebar/FilterSidebar', () => () => null);
jest.mock('../../components/ProductList/ProductList', () => () => null);
jest.mock('../../components/CategoryTester/CategoryTester', () => () => null);

const fetchFields = fetchFilterSidebarData as jest.Mock;
const fetchProducts = fetchProductsFromAPI as jest.Mock;

const FIELD_NAMES = [
  'Product Type',
  'Product Price',
  'Display Width',
  'Display Height',
  'Backlit',
];

function setHomeUrl(search: string) {
  window.history.pushState({}, '', `/${search}`);
}

describe('Home URL allowlist', () => {
  beforeEach(() => {
    localStorage.clear();
    fetchFields.mockReset();
    fetchProducts.mockReset();
    window.scrollTo = jest.fn();
    fetchFields.mockResolvedValue({
      data: FIELD_NAMES.map((field_name) => ({ field_name })),
    });
    fetchProducts.mockResolvedValue({ data: { products: [], totalProducts: 0 } });
  });

  it('does not show chips for srsltid, id, foo, or utm_source', async () => {
    setHomeUrl(
      '?srsltid=AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7&id=sajd&foo=bar&utm_source=google'
    );
    render(<Home />);

    await waitFor(() => expect(fetchFields).toHaveBeenCalled());
    await act(async () => {
      await fetchFields.mock.results[0].value;
    });

    expect(screen.queryByText(/srsltid:/)).toBeNull();
    expect(screen.queryByText(/id:/)).toBeNull();
    expect(screen.queryByText(/foo:/)).toBeNull();
    expect(screen.queryByText(/utm_source:/)).toBeNull();

    const url = new URLSearchParams(window.location.search);
    expect(url.get('srsltid')).toBe('AY6E962CgbdcSiHLwh9Xbz3B6JD-V__yfTEQ3nkrl1gLCXJYgchR-Cq7');
    expect(url.get('id')).toBe('sajd');
    expect(url.get('foo')).toBe('bar');
    expect(url.get('utm_source')).toBe('google');

    await waitFor(() => expect(fetchProducts).toHaveBeenCalled());
    const productQuery = fetchProducts.mock.calls.at(-1)[0] as URLSearchParams;
    expect(productQuery.has('srsltid')).toBe(false);
    expect(productQuery.has('id')).toBe(false);
    expect(productQuery.has('foo')).toBe(false);
    expect(productQuery.has('utm_source')).toBe(false);
  });

  it('loads valid filters with tracking params and Clear All keeps the tracking params', async () => {
    setHomeUrl(
      '?Product+Type=Retractable&Product+Price=0%2C50&Display+Width=10%2C20&Display+Height=5%2C8' +
        '&srsltid=abc&id=sajd&foo=bar&utm_source=google&searchTerms=banner&limit=54&offset=54&sortBy=price_desc'
    );
    render(<Home />);

    expect(await screen.findByText('Product Type: Retractable')).toBeTruthy();
    expect(screen.getByText('Product Price: $0–$50')).toBeTruthy();
    expect(screen.getByText('Display Width: 10-20 in')).toBeTruthy();
    expect(screen.getByText('Display Height: 5-8 in')).toBeTruthy();
    expect(screen.queryByText(/srsltid:/)).toBeNull();
    expect(screen.queryByText(/id:/)).toBeNull();
    expect(screen.queryByText(/foo:/)).toBeNull();
    expect(screen.queryByText(/utm_source:/)).toBeNull();

    await waitFor(() => expect(fetchProducts).toHaveBeenCalled());
    const productQuery = fetchProducts.mock.calls.at(-1)[0] as URLSearchParams;
    expect(productQuery.getAll('Product Type')).toEqual(['Retractable']);
    expect(productQuery.get('Product Price')).toBe('0,50');
    expect(productQuery.get('Display Width')).toBe('10,20');
    expect(productQuery.get('Display Height')).toBe('5,8');
    expect(productQuery.get('searchTerms')).toBe('banner');
    expect(productQuery.has('srsltid')).toBe(false);

    act(() => {
      screen.getByRole('button', { name: 'Clear Filters' }).click();
    });

    await waitFor(() => expect(screen.queryByText('Product Type: Retractable')).toBeNull());

    const url = new URLSearchParams(window.location.search);
    expect(url.get('srsltid')).toBe('abc');
    expect(url.get('id')).toBe('sajd');
    expect(url.get('foo')).toBe('bar');
    expect(url.get('utm_source')).toBe('google');
    expect(url.has('Product Type')).toBe(false);
    expect(url.has('Product Price')).toBe(false);
    expect(url.has('Display Width')).toBe(false);
    expect(url.has('Display Height')).toBe(false);
    expect(url.has('searchTerms')).toBe(false);
    expect(url.get('limit')).toBe('54');
    expect(url.get('offset')).toBe('0');
    expect(url.get('sortBy')).toBe('most_popular');
  });
});
