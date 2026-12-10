const fs = require('fs');
const os = require('os');
const path = require('path');
const { expect } = require('chai');
const pool = require('../../config/dbConfig');
const processProductFiltersCsvFile = require('../../services/import/productFiltersCsvProcessor');
const processProductCsvFile = require('../../services/import/csvProcessor');
const { updateProductFilterByCode } = require('../../services/productAdminService');
const { getTestAgent } = require('../helpers/testServer');

async function loadDimensionFieldIds() {
  const { rows } = await pool.query(
    `SELECT id, field_name FROM filter_fields WHERE field_name IN ('Display Width', 'Display Height')`
  );
  const byName = Object.fromEntries(rows.map((row) => [row.field_name, row.id]));
  return { widthId: byName['Display Width'], heightId: byName['Display Height'] };
}

async function loadSampleProduct() {
  const { rows } = await pool.query(
    `SELECT p.id, p.product_code, p.product_name, p.product_link, p.product_img_link,
            p.product_price, p.most_popular, p.hide_product,
            COALESCE(STRING_AGG(pc.category_id::text, ',' ORDER BY pc.category_id), '') AS category_ids
     FROM products p
     LEFT JOIN product_categories pc ON pc.product_id = p.id
     WHERE p.product_code IS NOT NULL AND TRIM(p.product_code) <> ''
     GROUP BY p.id
     ORDER BY p.id
     LIMIT 1`
  );
  return rows[0];
}

async function loadFilters(productId, fieldId) {
  const { rows } = await pool.query(
    `SELECT TRIM(filter_value) AS filter_value
     FROM product_filters
     WHERE product_id = $1 AND filter_field_id = $2
     ORDER BY TRIM(filter_value)`,
    [productId, fieldId]
  );
  return rows.map((row) => row.filter_value);
}

async function restoreFilters(productId, fieldId, values) {
  await pool.query(
    'DELETE FROM product_filters WHERE product_id = $1 AND filter_field_id = $2',
    [productId, fieldId]
  );
  for (const filter_value of values) {
    await pool.query(
      `INSERT INTO product_filters (product_id, filter_field_id, filter_value)
       VALUES ($1, $2, $3)
       ON CONFLICT (product_id, filter_field_id, filter_value) DO NOTHING`,
      [productId, fieldId, filter_value]
    );
  }
}

function writeTempCsv(name, contents) {
  const filePath = path.join(os.tmpdir(), `${name}-${Date.now()}.csv`);
  fs.writeFileSync(filePath, contents, 'utf8');
  return filePath;
}

function csvCell(value) {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function productsCsvRow(fields) {
  return fields.map(csvCell).join(',');
}

describe('dimension write paths — QA database', function () {
  this.timeout(120000);

  let product;
  let widthId;
  let heightId;
  let originalWidth;
  let originalHeight;

  before(async function () {
    product = await loadSampleProduct();
    expect(product, 'QA database must contain at least one product').to.exist;
    ({ widthId, heightId } = await loadDimensionFieldIds());
    expect(widthId).to.be.a('number');
    expect(heightId).to.be.a('number');
    originalWidth = await loadFilters(product.id, widthId);
    originalHeight = await loadFilters(product.id, heightId);
  });

  afterEach(async function () {
    if (!product) return;
    await restoreFilters(product.id, widthId, originalWidth);
    await restoreFilters(product.id, heightId, originalHeight);
  });

  it('accepts a product-filters dimension above 480 and stores multiple integers', async function () {
    const filePath = writeTempCsv(
      'dimension-valid',
      [
        'product_code,filter_field_id_4,Display Width,filter_field_id_6,Display Height',
        `${product.product_code},${widthId},"600,1200",${heightId},"96,5"`,
      ].join('\n')
    );

    try {
      await processProductFiltersCsvFile(filePath);
      expect(await loadFilters(product.id, widthId)).to.deep.equal(['1200', '600']);
      expect(await loadFilters(product.id, heightId)).to.deep.equal(['5', '96']);
    } finally {
      fs.unlinkSync(filePath);
    }
  });

  it('rejects an invalid product-filters dimension and performs no database writes', async function () {
    const beforeWidth = await loadFilters(product.id, widthId);
    const beforeHeight = await loadFilters(product.id, heightId);
    const filePath = writeTempCsv(
      'dimension-invalid',
      [
        'product_code,filter_field_id_4,Display Width,filter_field_id_6,Display Height',
        `${product.product_code},${widthId},96.5,${heightId},1200`,
      ].join('\n')
    );

    let thrown;
    try {
      await processProductFiltersCsvFile(filePath);
    } catch (err) {
      thrown = err;
    } finally {
      fs.unlinkSync(filePath);
    }

    expect(thrown).to.exist;
    expect(thrown.validationError).to.equal(true);
    expect(await loadFilters(product.id, widthId)).to.deep.equal(beforeWidth);
    expect(await loadFilters(product.id, heightId)).to.deep.equal(beforeHeight);
  });

  it('preserves blank product-filters dimension cells by clearing that field', async function () {
    const filePath = writeTempCsv(
      'dimension-blank',
      [
        'product_code,filter_field_id_4,Display Width,filter_field_id_6,Display Height',
        `${product.product_code},${widthId},,${heightId},96`,
      ].join('\n')
    );

    try {
      await processProductFiltersCsvFile(filePath);
      expect(await loadFilters(product.id, widthId)).to.deep.equal([]);
      expect(await loadFilters(product.id, heightId)).to.deep.equal(['96']);
    } finally {
      fs.unlinkSync(filePath);
    }
  });

  it('skips a products.csv row with a decimal or comma-separated dimension before writing that product', async function () {
    const beforeName = product.product_name;
    const beforeWidth = await loadFilters(product.id, widthId);
    const filePath = writeTempCsv(
      'products-invalid-dimension',
      [
        'product_code,product_name,product_link,product_img_link,product_price,most_popular,hide_product,category_ids,filter_field_id,filter_value',
        productsCsvRow([
          product.product_code,
          'Changed Name',
          product.product_link,
          product.product_img_link,
          product.product_price,
          '',
          '',
          product.category_ids,
          widthId,
          '96.5',
        ]),
      ].join('\n')
    );

    try {
      const result = await processProductCsvFile(filePath);
      expect(result.errorRows).to.have.lengthOf(1);
      expect(result.errorRows[0].reason).to.match(/positive integer/i);
      const { rows } = await pool.query('SELECT product_name FROM products WHERE id = $1', [product.id]);
      expect(rows[0].product_name).to.equal(beforeName);
      expect(await loadFilters(product.id, widthId)).to.deep.equal(beforeWidth);
    } finally {
      fs.unlinkSync(filePath);
    }
  });

  it('accepts a products.csv dimension above 480', async function () {
    const filePath = writeTempCsv(
      'products-valid-dimension',
      [
        'product_code,product_name,product_link,product_img_link,product_price,most_popular,hide_product,category_ids,filter_field_id,filter_value',
        productsCsvRow([
          product.product_code,
          product.product_name,
          product.product_link,
          product.product_img_link,
          product.product_price,
          product.most_popular ?? '',
          product.hide_product ?? '',
          product.category_ids,
          widthId,
          '600',
        ]),
      ].join('\n')
    );

    try {
      const result = await processProductCsvFile(filePath);
      expect(result.errorRows).to.deep.equal([]);
      expect(await loadFilters(product.id, widthId)).to.include('600');
    } finally {
      fs.unlinkSync(filePath);
    }
  });

  it('accepts an admin dimension above 480 and rejects a changed decimal', async function () {
    await updateProductFilterByCode(product.product_code, {
      filter_field_id: widthId,
      value_index: 1,
      filter_value: '600',
    });
    expect(await loadFilters(product.id, widthId)).to.include('600');

    let thrown;
    try {
      await updateProductFilterByCode(product.product_code, {
        filter_field_id: widthId,
        value_index: 1,
        filter_value: '96.5',
      });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).to.exist;
    expect(thrown.status).to.equal(400);
    expect(await loadFilters(product.id, widthId)).to.include('600');
  });

  it('keeps an unchanged historical decimal dimension on admin save', async function () {
    await restoreFilters(product.id, widthId, ['96.5']);
    const result = await updateProductFilterByCode(product.product_code, {
      filter_field_id: widthId,
      value_index: 1,
      filter_value: '96.5',
    });
    expect(result.product_code).to.equal(product.product_code);
    expect(await loadFilters(product.id, widthId)).to.deep.equal(['96.5']);
  });

  it('still rejects unauthorized product filter updates', async function () {
    const agent = getTestAgent();
    const res = await agent
      .put(`/api/products/by-code/${encodeURIComponent(product.product_code)}/filters`)
      .send({ filter_field_id: widthId, value_index: 1, filter_value: '600' });
    expect(res.status).to.equal(401);
  });
});
