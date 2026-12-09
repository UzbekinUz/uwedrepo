import crypto from 'node:crypto';
import { config } from './config.js';

/** Ishga tushgan botning username'i (getMe dan). Bo'sh bo'lsa — bot o'chiq, xabarlar yuborilmaydi. */
export const bot = { username: '' };

export class TelegramError extends Error {
  constructor(method, code, description) {
    super(`Telegram ${method}: ${description || code}`);
    this.code = code;
    // 400 (chat topilmadi) va 403 (foydalanuvchi botni bloklagan) — qayta urinish foydasiz
    this.permanent = code === 400 || code === 403;
  }
}

/** Bot API'ga to'g'ridan-to'g'ri fetch */
export async function tg(method, body) {
  const r = await fetch(`${config.telegramApi}/bot${config.telegramToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new TelegramError(method, j.error_code || r.status, j.description);
  return j.result;
}

export const sendMessage = (chatId, text, extra = {}) => tg('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });

/** HTML parse_mode uchun foydalanuvchi matnini xavfsizlash */
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Mini App tugmasi: Telegram faqat https manzilni qabul qiladi, lokalda oddiy havola bilan almashtiriladi */
export const hasHttps = () => config.publicUrl.startsWith('https://');
export const appUrl = (path) => `${config.publicUrl}${path}`;
export function webAppButton(text, path) {
  return hasHttps() ? { text, web_app: { url: appUrl(path) } } : null;
}

export const botLink = (param) => `https://t.me/${bot.username || 'NavbatuzBot'}${param ? `?start=${param}` : ''}`;

/** Webhook maxfiy sarlavhasi: token va JWT sirdan hosil qilinadi (Telegram: 1–256 belgi, [A-Za-z0-9_-]) */
export const webhookSecret = () => crypto.createHash('sha256').update(`${config.telegramToken}:${config.jwtSecret}`).digest('hex');
export const webhookPath = '/api/telegram/webhook';

const ALLOWED = ['message', 'callback_query'];

/**
 * production (https manzil bor): webhook. Lokal: long polling (ochiq domen kerak emas).
 * Bir vaqtda faqat bitta server nusxasi polling qilishi mumkin.
 */
export async function startBot(handleUpdate) {
  if (!config.telegramToken) {
    console.log("[telegram] TELEGRAM_BOT_TOKEN yo'q — bot va xabarlar o'chiq");
    return;
  }
  const useWebhook = config.isProd && hasHttps();
  try {
    bot.username = (await tg('getMe')).username;
    if (useWebhook) {
      await tg('setWebhook', { url: `${config.publicUrl}${webhookPath}`, secret_token: webhookSecret(), allowed_updates: ALLOWED });
    } else {
      await tg('deleteWebhook');
    }
    await tg('setMyCommands', {
      commands: [
        { command: 'start', description: 'Bosh menyu' },
        { command: 'my', description: 'Mening bronlarim' },
        { command: 'day', description: 'Mening kunim (ustalar uchun)' },
        { command: 'lang', description: "Tilni o'zgartirish / Сменить язык" },
        { command: 'delete_me', description: "Ma'lumotlarimni o'chirish" },
      ],
    }).catch(() => {});
  } catch (e) {
    console.error('[telegram] bot ishga tushmadi:', e.message);
    bot.username = '';
    return;
  }
  console.log(`[telegram] bot ishlayapti: @${bot.username} (${useWebhook ? 'webhook' : 'polling'})`);
  if (useWebhook) return;

  let offset = 0;
  (async function poll() {
    for (;;) {
      try {
        const updates = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ALLOWED });
        for (const u of updates) {
          offset = u.update_id + 1;
          await handleUpdate(u).catch((e) => console.error('[telegram] update:', e.message));
        }
      } catch (e) {
        console.error('[telegram] polling:', e.message);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  })();
}
