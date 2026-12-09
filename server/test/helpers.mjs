// Testlar uchun umumiy muhit: xotiradagi MongoDB replica set (tranzaksiyalar uchun) va soxta Telegram API
import crypto from 'node:crypto';
import http from 'node:http';

export const BOT_TOKEN = 'TEST:TOKEN';
export const tgCalls = [];
let mem, server, tgMock, messageId = 1;

export async function setup() {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  mem = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  tgMock = http
    .createServer((req, res) => {
      let b = '';
      req.on('data', (c) => (b += c));
      req.on('end', () => {
        const method = req.url.split('/').pop();
        const body = JSON.parse(b || '{}');
        tgCalls.push({ method, body });
        res.setHeader('content-type', 'application/json');
        if (body.chat_id === 'blocked') return res.end(JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }));
        res.end(JSON.stringify({ ok: true, result: method === 'sendMessage' ? { message_id: messageId++ } : true }));
      });
    })
    .listen(0);
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: mem.getUri('test'),
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TELEGRAM_API_URL: `http://127.0.0.1:${tgMock.address().port}`,
    PUBLIC_URL: 'https://navbat.test',
    SUPERADMIN_TELEGRAM_IDS: '999',
    SMS_PROVIDER: 'log',
    JWT_SECRET: 'test-secret',
  });
  const { connectDb } = await import('../src/db.js');
  await connectDb();
  const { bot } = await import('../src/telegram.js');
  bot.username = 'NavbatTestBot'; // bot "ishlayapti": xabarlar soxta API'ga ketadi
  const { createApp } = await import('../src/app.js');
  server = createApp().listen(0);
  return `http://127.0.0.1:${server.address().port}/api`;
}

export async function teardown() {
  server?.close();
  tgMock?.close();
  await (await import('mongoose')).default.disconnect();
  await mem?.stop();
}

/** Telegram WebApp initData'ni bot tokeni bilan imzolaydi (Telegram qanday qilsa, xuddi shunday) */
export function initData(user, { authDate = Math.floor(Date.now() / 1000), token = BOT_TOKEN } = {}) {
  const p = new URLSearchParams({ auth_date: String(authDate), query_id: 'AAE', user: JSON.stringify(user) });
  const check = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  return p.toString();
}

/** fetch yordamchisi: JSON, cookie va Mini App sarlavhasi */
export function client(base, { tgUser, cookie } = {}) {
  const jar = { cookie };
  const call = async (method, path, body) => {
    const headers = { ...(body && { 'Content-Type': 'application/json' }) };
    if (tgUser) headers['X-Telegram-Init-Data'] = initData(tgUser);
    if (jar.cookie) headers.Cookie = jar.cookie;
    const r = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    const set = r.headers.get('set-cookie');
    if (set) jar.cookie = set.split(';')[0];
    const j = (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
    return { s: r.status, j };
  };
  return {
    jar,
    get: (p) => call('GET', p),
    post: (p, b) => call('POST', p, b ?? {}),
    patch: (p, b) => call('PATCH', p, b),
    put: (p, b) => call('PUT', p, b),
    del: (p, b) => call('DELETE', p, b),
  };
}

export const sentTo = (chatId) => tgCalls.filter((c) => c.method === 'sendMessage' && String(c.body.chat_id) === String(chatId));
export const lastTo = (chatId) => sentTo(chatId).at(-1);
export const clearCalls = () => tgCalls.splice(0);

/** Botga foydalanuvchi xabari / tugma bosilishini yuboradi */
let updateId = 1;
export async function say(from, text, extra = {}) {
  const { handleUpdate } = await import('../src/bot.js');
  await handleUpdate({ update_id: updateId++, message: { message_id: updateId, from, chat: { id: from.id, type: 'private' }, date: 0, text, ...extra } });
}
export async function press(from, data, messageIdArg = 1) {
  const { handleUpdate } = await import('../src/bot.js');
  await handleUpdate({ update_id: updateId++, callback_query: { id: String(updateId), from, data, message: { message_id: messageIdArg, chat: { id: from.id, type: 'private' } } } });
}
