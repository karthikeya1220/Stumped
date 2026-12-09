import mongoose from 'mongoose';
import { config } from './config.js';

let connectPromise = null;

/** Connect to MongoDB once and reuse the connection across requests. */
export async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectPromise) {
    connectPromise = mongoose
      .connect(config.mongoUri)
      .then(() => mongoose.connection)
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  return connectPromise;
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}
