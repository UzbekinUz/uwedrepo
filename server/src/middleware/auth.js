import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Business, Member, User } from '../models/index.js';
import { HttpError, wrap } from './util.js';

/* ---------- Admin panel: httpOnly + Secure cookie, 30 kun ---------- */
export const COOKIE = 'nb_session';
const cookieOpts = () => ({ httpOnly: true, secure: config.isProd, sameSite: 'strict', path: '/api', maxAge: config.sessionDays * 86400e3 });

export function setSession(res, user) {
  const token = jwt.sign({ uid: String(user._id) }, config.jwtSecret, { expiresIn: `${config.sessionDays}d` });
  res.cookie(COOKIE, token, cookieOpts());
}
export const clearSession = (res) => res.clearCookie(COOKIE, { ...cookieOpts(), maxAge: undefined });

export const isSuperAdmin = (user) => !!user?.telegramId && config.superAdmins.includes(String(user.telegramId));

export const requireSession = wrap(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE];
  if (!token) throw new HttpError(401, 'Avval tizimga kiring');
  let uid;
  try {
    ({ uid } = jwt.verify(token, config.jwtSecret));
  } catch {
    throw new HttpError(401, 'Sessiya tugagan, qaytadan kiring');
  }
  const user = await User.findById(uid);
  if (!user || user.blocked) throw new HttpError(401, 'Avval tizimga kiring');
  req.user = user;
  next();
});

/**
 * Biznesga a'zolikni har so'rovda tekshiradi: /:bid dagi biznes, foydalanuvchining shu biznesdagi roli.
 * Super-admin barcha bizneslarga ega huquqi bilan kira oladi (qo'llab-quvvatlash uchun).
 */
export const requireMember = (...roles) =>
  wrap(async (req, _res, next) => {
    const bid = req.params.bid;
    if (!/^[a-f\d]{24}$/i.test(bid || '')) throw new HttpError(404, 'Biznes topilmadi');
    const business = await Business.findOne({ _id: bid, status: { $ne: 'deleted' } });
    if (!business) throw new HttpError(404, 'Biznes topilmadi');
    const m = await Member.findOne({ business: bid, user: req.user._id });
    const role = m?.role || (isSuperAdmin(req.user) ? 'owner' : null);
    if (!role) throw new HttpError(404, 'Biznes topilmadi'); // boshqa biznes borligini ham oshkor qilmaymiz
    if (roles.length && !roles.includes(role)) throw new HttpError(403, "Bu amal uchun huquqingiz yo'q");
    if (business.status === 'blocked' && !isSuperAdmin(req.user)) throw new HttpError(403, "Biznes bloklangan. Qo'llab-quvvatlash bilan bog'laning.");
    req.business = business;
    req.role = role;
    next();
  });

/* ---------- Mini App: har so'rovda initData imzosi serverda tekshiriladi ---------- */
const INIT_DATA_MAX_AGE = 24 * 3600; // soniya

/** Telegram WebApp initData'ni tekshiradi; to'g'ri bo'lsa { user } qaytaradi, aks holda null */
export function verifyInitData(initData, botToken = config.telegramToken, nowSec = Math.floor(Date.now() / 1000)) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[a-f\d]{64}$/i.test(hash)) return null;
  params.delete('hash');
  const dataCheck = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(hash, 'hex'))) return null;
  const authDate = Number(params.get('auth_date'));
  if (!authDate || nowSec - authDate > INIT_DATA_MAX_AGE) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null');
    if (!user?.id) return null;
    return { user, startParam: params.get('start_param') || '' };
  } catch {
    return null;
  }
}

/** Telegram foydalanuvchisini bazada yangilaydi yoki yaratadi (ism, username) */
export async function upsertTgUser(from) {
  const set = { firstName: from.first_name || '', lastName: from.last_name || '', username: from.username || '' };
  const lc = (from.language_code || '').slice(0, 2);
  return User.findOneAndUpdate(
    { telegramId: String(from.id) },
    { $set: set, $setOnInsert: { telegramId: String(from.id), ...(lc === 'ru' && { lang: 'ru' }) } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
}

/** Mini App so'rovlari: foydalanuvchi ID'si faqat imzolangan initData'dan olinadi */
export const requireTgUser = wrap(async (req, _res, next) => {
  let from = verifyInitData(req.get('x-telegram-init-data'))?.user;
  // Lokal sinov (DEV_AUTH=1, faqat production emas): brauzerda Telegram'siz ochish
  const dev = !from && config.devAuth && /^\d{1,15}$/.test(req.get('x-dev-user') || '');
  if (dev) from = { id: req.get('x-dev-user'), first_name: 'Dev', last_name: `User ${req.get('x-dev-user')}` };
  if (!from) throw new HttpError(401, "Telegram ichida oching: imzo tekshiruvdan o'tmadi");
  const user = await upsertTgUser(from);
  if (dev && !user.phone) {
    // brauzerda kontakt ulashib bo'lmaydi: lokal sinov uchun soxta raqam
    user.phone = `+998900${String(from.id).padStart(6, '0').slice(-6)}`;
    await user.save();
  }
  if (user.blocked) throw new HttpError(403, 'Akkaunt bloklangan');
  req.user = user;
  next();
});
