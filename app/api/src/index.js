import { config } from './config.js';
import { getApp } from './app.js';

const app = await getApp();
console.log(`Connected to MongoDB at ${config.mongoUri}`);

export const server = app.listen(config.port, () => {
  console.log(`STUMPED API running at http://localhost:${config.port}`);
});
