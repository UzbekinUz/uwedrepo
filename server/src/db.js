import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from './config.js';
import { ALL_MODELS } from './models/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let memServer = null;

/**
 * MONGODB_URI bo'sh bo'lsa (lokal ishlab chiqish): diskda saqlanadigan bir tugunli replica set ishga tushadi.
 * Replica set kerak, chunki bron yaratish va ko'chirish Mongo tranzaksiyasida bajariladi.
 */
export async function connectDb(uri = config.mongoUri) {
  if (!uri) {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    const dbPath = path.join(here, '..', '.mongo-data');
    fs.mkdirSync(dbPath, { recursive: true });
    memServer = await MongoMemoryReplSet.create({
      replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger' },
      instanceOpts: [{ dbPath, port: 27019 }],
    });
    uri = memServer.getUri('navbatuz');
    console.log('[db] lokal MongoDB (replica set):', uri);
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  // Noyob indekslar (ayniqsa slotlocks) ilova ishga tushishidan oldin mavjud bo'lishi shart
  for (const M of ALL_MODELS) await M.createCollection().catch(() => {});
  await Promise.all(ALL_MODELS.map((M) => M.syncIndexes()));
  console.log('[db] ulandi');
}

export async function disconnectDb() {
  await mongoose.disconnect();
  await memServer?.stop();
}
