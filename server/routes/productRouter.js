const { Router } = require('express');
const { paginate, verifyJwt } = require('../middleware');
const { productController, productAdminController } = require('../controllers');

// app.get('/products', paginate.paginateProducts, productController.getAllProducts);

const productRouter = Router();

productRouter
    .route('/')
    //.get(paginate.paginateProducts, productController.getAllProducts)
    .get(paginate.paginateProducts, productController.getProducts)

productRouter
    .route('/mega')
    .get(productController.getMegaFilteredProductItems)

productRouter
    .route('/price-range')
    .get(productController.getPriceRange)   
    
productRouter
    .route('/width-range')
    .get(productController.getWidthRange);
  
productRouter
    .route('/height-range')
    .get(productController.getHeightRange);

productRouter
    .route('/by-code/:productCode')
    .get(verifyJwt, productAdminController.getByCode)
    .put(verifyJwt, productAdminController.updateByCode)
    .delete(verifyJwt, productAdminController.deleteByCode);

productRouter
    .route('/by-code')
    .post(verifyJwt, productAdminController.create);

productRouter
    .route('/by-code/:productCode/filters')
    .get(verifyJwt, productAdminController.getFiltersByCode)
    .put(verifyJwt, productAdminController.updateFilterByCode);

module.exports = productRouter;