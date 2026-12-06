import mongoose from 'mongoose';
import { config } from './config.js';
import { initDataFromDb } from './data/index.js';
import { initGridBoards } from './data/grid-boards.js';
import { initTitleRunPool } from './engine/titlerun.js';

declare global {
  var __stumpedReadyPromise: Promise<void> | undefined;
}

export async function ensureBackendReady() {
  if (!globalThis.__stumpedReadyPromise) {
    globalThis.__stumpedReadyPromise = (async () => {
      if (mongoose.connection.readyState !== 1) {
        await mongoose.connect(config.mongoUri);
      }
      await initDataFromDb();
      initGridBoards();
      initTitleRunPool();
    })().catch((err) => {
      globalThis.__stumpedReadyPromise = undefined;
      throw err;
    });
  }
  await globalThis.__stumpedReadyPromise;
}
