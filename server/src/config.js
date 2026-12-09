import 'dotenv/config';

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

if (isProd && !env.JWT_SECRET) throw new Error('JWT_SECRET majburiy (production)');
if (isProd && !env.MONGODB_URI) throw new Error('MONGODB_URI majburiy (production): MongoDB Atlas ulanish satrini kiriting');

const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

export const config = {
  isProd,
  isTest,
  port: Number(env.PORT) || 5000,
  mongoUri: env.MONGODB_URI || '',
  jwtSecret: env.JWT_SECRET || 'dev-secret-change-me',
  // Ochiq manzil (Render o'zi RENDER_EXTERNAL_URL beradi): webhook, Mini App va panel havolalari shundan olinadi
  publicUrl: (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:5173').replace(/\/$/, ''),
  telegramToken: env.TELEGRAM_BOT_TOKEN || '',
  telegramApi: env.TELEGRAM_API_URL || 'https://api.telegram.org', // testlarda soxta serverga almashtiriladi
  // Platforma egalari (super-admin): Telegram ID lar, vergul bilan
  superAdmins: list(env.SUPERADMIN_TELEGRAM_IDS),
  // SMS: "log" — kod server logiga yoziladi (faqat lokal), "eskiz" — Eskiz.uz, bo'sh — SMS orqali kirish o'chiq
  smsProvider: env.SMS_PROVIDER || (isProd ? '' : 'log'),
  eskiz: { email: env.ESKIZ_EMAIL || '', password: env.ESKIZ_PASSWORD || '', from: env.ESKIZ_FROM || '4546', api: env.ESKIZ_API_URL || 'https://notify.eskiz.uz/api' },
  // Lokal sinov: brauzerda (Telegram'siz) Mini App'ni ochish uchun. Productionda hech qachon yoqilmaydi.
  devAuth: !isProd && env.DEV_AUTH === '1',
  sessionDays: 30,
};
