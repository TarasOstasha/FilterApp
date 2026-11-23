const { Router } = require('express');
const { verifyJwt } = require('../middleware');
const { exportController } = require('../controllers');

const exportRouter = Router();

// Dynamic export route based on type
exportRouter
    .get('/:type', verifyJwt, exportController.exportData);

module.exports = exportRouter;
