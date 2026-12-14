import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { startBot } from './telegram.js';
import { handleUpdate } from './bot.js';
import { startScheduler } from './notify.js';
import { createApp } from './app.js';

await connectDb();
await startBot(handleUpdate);
const stopScheduler = startScheduler();
const server = createApp().listen(config.port, () => console.log(`[server] http://localhost:${config.port}`));

// Render yangi versiyani ishga tushirgach eskisiga SIGTERM yuboradi: yangi so'rov qabul qilmay,
// boshlangan so'rovlarni tugatib, bazadan uzilib chiqamiz (10 soniyadan oshsa majburan)
let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`[server] ${signal}: to'xtatilmoqda`);
  stopScheduler();
  setTimeout(() => process.exit(0), 10e3).unref();
  const closed = new Promise((r) => server.close(() => r()));
  server.closeIdleConnections?.();
  await closed;
  await disconnectDb().catch(() => {});
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
