const { expect } = require('chai');
const {
  isDimensionFieldName,
  validatePositiveIntegerDimension,
  validateProductsCsvDimensionValue,
  isUnchangedHistoricalDimension,
} = require('../../utils/dimensionValue');
const { collectFilterValuesForRow } = require('../../services/import/productFiltersCsvProcessor');

describe('dimensionValue — positive integer validation', function () {
  it('identifies Display Width and Display Height by field name', function () {
    expect(isDimensionFieldName('Display Width')).to.equal(true);
    expect(isDimensionFieldName('Display Height')).to.equal(true);
    expect(isDimensionFieldName(' Display Width ')).to.equal(true);
    expect(isDimensionFieldName('Product Type')).to.equal(false);
    expect(isDimensionFieldName('Product Price')).to.equal(false);
  });

  it('accepts positive integers, including values above 480', function () {
    for (const value of ['1', '96', '240', '480', '600', '1200', ' 600 ']) {
      const result = validatePositiveIntegerDimension(value);
      expect(result.ok, value).to.equal(true);
      expect(result.value).to.equal(String(value).trim());
    }
  });

  it('rejects decimals, zero, negatives, units, and non-numeric values', function () {
    for (const value of ['0', '-10', '1.5', '96.5', '96.0', '96 in', '8ft', 'abc', 'Infinity', '096', '']) {
      const result = validatePositiveIntegerDimension(value);
      expect(result.ok, value).to.equal(false);
    }
  });

  it('rejects integers larger than Number.MAX_SAFE_INTEGER', function () {
    const result = validatePositiveIntegerDimension('9007199254740992');
    expect(result.ok).to.equal(false);
    expect(Number.isSafeInteger(Number('9007199254740992'))).to.equal(false);
  });

  it('rejects comma-separated values on the products.csv path', function () {
    expect(validateProductsCsvDimensionValue('96,120').ok).to.equal(false);
    expect(validateProductsCsvDimensionValue('96,5').ok).to.equal(false);
    expect(validateProductsCsvDimensionValue('600').ok).to.equal(true);
  });

  it('treats only an unchanged stored value as historical', function () {
    expect(isUnchangedHistoricalDimension('96.5', '96.5')).to.equal(true);
    expect(isUnchangedHistoricalDimension(' 96.5 ', '96.5')).to.equal(true);
    expect(isUnchangedHistoricalDimension('96.5', '96')).to.equal(false);
    expect(isUnchangedHistoricalDimension('600', '')).to.equal(false);
  });
});

describe('product_filters.csv import — Display Width and Display Height', function () {
  const filterFieldMap = new Map([
    [
      4,
      {
        field_name: 'Display Width',
        allowed_values_set: new Set(['1', '96', '240', '480']),
        field_type: 'range',
      },
    ],
    [
      6,
      {
        field_name: 'Display Height',
        allowed_values_set: new Set(['1', '96', '240', '480']),
        field_type: 'range',
      },
    ],
    [
      2,
      {
        field_name: 'Product Type',
        allowed_values_set: new Set(['backdrop', 'trade show booth']),
        field_type: 'checkbox',
      },
    ],
    [
      19,
      {
        field_name: 'Backlit',
        allowed_values_set: new Set(['backlit', 'non-backlit']),
        field_type: 'checkbox',
      },
    ],
  ]);

  const dimensionCols = [
    { idCol: 'filter_field_id_4', valueCol: 'Display Width', idNumber: 4 },
    { idCol: 'filter_field_id_6', valueCol: 'Display Height', idNumber: 6 },
  ];

  it('accepts a new dimension above 480 that is absent from allowed_values', function () {
    const { touchedFields, validationErrors } = collectFilterValuesForRow(
      {
        filter_field_id_4: '4',
        'Display Width': '600',
        filter_field_id_6: '6',
        'Display Height': '1200',
      },
      28,
      dimensionCols,
      filterFieldMap
    );

    expect(validationErrors).to.have.lengthOf(0);
    expect(touchedFields.get(4)).to.deep.equal({ values: ['600'] });
    expect(touchedFields.get(6)).to.deep.equal({ values: ['1200'] });
  });

  it('keeps comma-separated integer dimensions as separate values', function () {
    const { touchedFields, validationErrors } = collectFilterValuesForRow(
      {
        filter_field_id_4: '4',
        'Display Width': '96,120',
        filter_field_id_6: '6',
        'Display Height': '96,5',
      },
      28,
      dimensionCols,
      filterFieldMap
    );

    expect(validationErrors).to.have.lengthOf(0);
    expect(touchedFields.get(4)).to.deep.equal({ values: ['96', '120'] });
    expect(touchedFields.get(6)).to.deep.equal({ values: ['96', '5'] });
  });

  it('rejects decimals and invalid dimensions', function () {
    for (const value of ['0', '-10', '1.5', '96.5', '96.0', '96 in', '8ft', 'abc', 'Infinity']) {
      const { validationErrors } = collectFilterValuesForRow(
        {
          filter_field_id_4: '4',
          'Display Width': value,
          filter_field_id_6: '6',
          'Display Height': '96',
        },
        28,
        dimensionCols,
        filterFieldMap
      );
      expect(validationErrors.length, value).to.be.above(0);
    }
  });

  it('preserves blank dimension cells as a clear', function () {
    const { touchedFields, validationErrors } = collectFilterValuesForRow(
      {
        filter_field_id_4: '4',
        'Display Width': '',
        filter_field_id_6: '6',
        'Display Height': '96',
      },
      28,
      dimensionCols,
      filterFieldMap
    );

    expect(validationErrors).to.have.lengthOf(0);
    expect(touchedFields.get(4)).to.deep.equal({ values: [] });
    expect(touchedFields.get(6)).to.deep.equal({ values: ['96'] });
  });

  it('still rejects checkbox values missing from allowed_values', function () {
    const { validationErrors } = collectFilterValuesForRow(
      {
        filter_field_id_2: '2',
        'Product Type': 'Not A Real Type',
        filter_field_id_19: '19',
        Backlit: 'Backlit',
      },
      28,
      [
        { idCol: 'filter_field_id_2', valueCol: 'Product Type', idNumber: 2 },
        { idCol: 'filter_field_id_19', valueCol: 'Backlit', idNumber: 19 },
      ],
      filterFieldMap
    );

    expect(validationErrors.length).to.be.above(0);
    expect(validationErrors[0].error).to.match(/not found in filter_fields allowed_values/i);
  });
});
