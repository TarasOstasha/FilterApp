const { Router } = require('express');
const { verifyJwt } = require('../middleware');
const { filterFieldController, filterFieldAdminController } = require('../controllers');


// app.get('/filterField', filterFieldController.getAllFilterFields);


const filterFieldsRouter = Router();

filterFieldsRouter
  .route('/')
  .get(filterFieldController.getAllFilterFields)
  .post(verifyJwt, filterFieldAdminController.create);

filterFieldsRouter
  .route('/by-id/:id')
  .get(verifyJwt, filterFieldAdminController.getById)
  .put(verifyJwt, filterFieldAdminController.updateById)
  .delete(verifyJwt, filterFieldAdminController.deleteById);





module.exports = filterFieldsRouter;
