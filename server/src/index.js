import { config } from './config.js';
import { connectDb } from './db.js';
import { startBot } from './telegram.js';
import { handleUpdate } from './bot.js';
import { startScheduler } from './notify.js';
import { createApp } from './app.js';

await connectDb();
await startBot(handleUpdate);
startScheduler();
createApp().listen(config.port, () => console.log(`[server] http://localhost:${config.port}`));
