const { Router } = require('express');
const { verifyJwt } = require('../middleware');
const { categoryController, categoryAdminController } = require('../controllers');


// app.get('/category', categoryController.getAllCategories);

const categoryRouter = Router();
categoryRouter
    .route('/')
    .get(categoryController.getAllCategories)
    .post(verifyJwt, categoryAdminController.create);

categoryRouter
    .route('/by-category-id/:categoryId')
    .get(verifyJwt, categoryAdminController.getByCategoryId)
    .put(verifyJwt, categoryAdminController.updateByCategoryId)
    .delete(verifyJwt, categoryAdminController.deleteByCategoryId);




module.exports = categoryRouter;