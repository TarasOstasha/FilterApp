const { Router } = require('express');
const { authController } = require('../controllers');
const { verifyJwt, loginRateLimit } = require('../middleware');
const authRouter = Router();

authRouter.post('/login', loginRateLimit, authController.login);
authRouter.post('/change-password', verifyJwt, authController.changePassword);

module.exports = authRouter;




