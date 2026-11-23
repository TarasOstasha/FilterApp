const { Router } = require('express');
const { importController } = require('../controllers');
const { upload, verifyJwt } = require('../middleware');

const importRouter = Router();

importRouter
    .post('/category', verifyJwt, upload.uploadCsvData, importController.importCategories)
    .post('/product', verifyJwt, upload.uploadCsvData, importController.importProducts)
    .post('/product-remove', verifyJwt, upload.uploadCsvData, importController.importRemoveProducts)
    .post('/product-category', verifyJwt, upload.uploadCsvData, importController.importProductCategories)
    .post('/product-filter', verifyJwt, upload.uploadCsvData, importController.importProductFilters)
    .post('/filter-field', verifyJwt, upload.uploadCsvData, importController.importFilterFields);

module.exports = importRouter;
