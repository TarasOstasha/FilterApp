require('dotenv').config();
const http = require('node:http');
const chalk = require('chalk');
const { validateJwtSecret } = require('./config/validateJwtSecret');

validateJwtSecret();

const app = require('./app');

const PORT = process.env.PORT ?? 5000;

const httpServer = http.createServer(app);

httpServer.listen(PORT, () =>
  console.log(chalk.blue(`Server is listening http://localhost:${PORT}`))
);