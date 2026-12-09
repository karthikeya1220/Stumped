import 'dotenv/config';
import { getApp } from './app.js';
import { config } from './config.js';

const app = await getApp();
const server = app.listen(config.port, () => {
  console.log(`Stumped MERN API running at http://localhost:${config.port}`);
});

export { app, server };
