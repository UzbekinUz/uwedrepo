import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { AuthCode, Member, User } from '../models/index.js';
import { bot, botLink } from '../telegram.js';
import { sendSms, smsEnabled } from '../sms.js';
import { clearSession, isSuperAdmin, requireSession, setSession } from '../middleware/auth.js';
import { HttpError, normalizePhone, wrap } from '../middleware/util.js';

const r = Router();

export const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const codeHash = (id, code) => crypto.createHmac('sha256', config.jwtSecret).update(`${id}:${code}`).digest('hex');
export const newCode = () => String(crypto.randomInt(100000, 1000000));
const sameHash = (a, b) => !!a && !!b && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Kodni tekshiradi: 5 ta noto'g'ri urinishdan keyin kod o'chadi */
async function checkCode(doc, code) {
  if (doc.attempts >= 5) {
    await doc.deleteOne();
    throw new HttpError(429, 'Urinishlar tugadi, yangi kod oling');
  }
  if (!sameHash(doc.codeHash, codeHash(doc._id, code))) {
    doc.attempts += 1;
    await doc.save();
    throw new HttpError(400, "Kod noto'g'ri");
  }
  await doc.deleteOne(); // kod bir martalik
}

export async function sessionInfo(user) {
  const ms = await Member.find({ user: user._id }).populate('business', 'name slug status category').lean();
  return {
    user: { id: user._id, name: user.name, phone: user.phone || '', telegram: !!user.telegramId, lang: user.lang || 'uz' },
    superAdmin: isSuperAdmin(user),
    memberships: ms.filter((m) => m.business && m.business.status !== 'deleted').map((m) => ({ role: m.role, business: { id: m.business._id, name: m.business.name, slug: m.business.slug, status: m.business.status } })),
    bot: bot.username,
    sms: smsEnabled(),
  };
}

/* ---------- 1-variant: Telegram orqali kod (bot bir martalik kod yuboradi) ---------- */
r.post(
  '/telegram/start',
  wrap(async (_req, res) => {
    if (!bot.username) throw new HttpError(503, 'Telegram bot sozlanmagan');
    const token = crypto.randomBytes(18).toString('base64url');
    await AuthCode.create({ kind: 'tg_login', tokenHash: sha(token), expiresAt: new Date(Date.now() + 10 * 60e3) });
    res.json({ token, url: botLink(`login_${token}`) });
  })
);

r.get(
  '/telegram/status/:token',
  wrap(async (req, res) => {
    const s = await AuthCode.findOne({ kind: 'tg_login', tokenHash: sha(req.params.token), expiresAt: { $gt: new Date() } }).select('codeHash');
    res.json({ expired: !s, started: !!s?.codeHash });
  })
);

r.post(
  '/telegram/verify',
  wrap(async (req, res) => {
    const { token, code } = z.object({ token: z.string().min(16).max(64), code: z.string().regex(/^\d{6}$/, '6 xonali kod') }).parse(req.body);
    const s = await AuthCode.findOne({ kind: 'tg_login', tokenHash: sha(token), expiresAt: { $gt: new Date() } });
    if (!s) throw new HttpError(410, 'Kod eskirgan, qaytadan boshlang');
    if (!s.codeHash || !s.telegramId) throw new HttpError(409, 'Avval botda Start tugmasini bosing');
    await checkCode(s, code);
    const user = await User.findOne({ telegramId: s.telegramId });
    if (!user || user.blocked) throw new HttpError(403, 'Akkaunt topilmadi yoki bloklangan');
    setSession(res, user);
    res.json(await sessionInfo(user));
  })
);

/* ---------- 2-variant: telefon + 6 xonali SMS kod (5 daqiqa, 5 urinish, raqamga daqiqasiga 1 ta SMS) ---------- */
const phoneSchema = z.string().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) ctx.addIssue({ code: 'custom', message: "Telefon raqam noto'g'ri" });
  return p;
});

/** Shu raqamga bog'langan va biznesda a'zo foydalanuvchi */
async function memberByPhone(phone) {
  const users = await User.find({ phone, blocked: false }).sort({ updatedAt: -1 }).limit(5);
  for (const u of users) if (await Member.exists({ user: u._id })) return u;
  return null;
}

r.post(
  '/otp/request',
  wrap(async (req, res) => {
    if (!smsEnabled()) throw new HttpError(503, "SMS orqali kirish hozircha o'chiq. Telegram orqali kiring.");
    const { phone } = z.object({ phone: phoneSchema }).parse(req.body);
    const recent = await AuthCode.findOne({ kind: 'sms', phone, createdAt: { $gt: new Date(Date.now() - 60e3) } });
    if (recent) throw new HttpError(429, "Kod yaqinda yuborildi, 1 daqiqadan keyin qayta so'rang");
    // SMS pulli: faqat biznesga ulangan raqamga yuboriladi. Javob bir xil — raqam bazada bor-yo'qligi oshkor bo'lmaydi.
    const user = await memberByPhone(phone);
    if (user) {
      await AuthCode.deleteMany({ kind: 'sms', phone });
      const code = newCode();
      const doc = new AuthCode({ kind: 'sms', phone, user: user._id, expiresAt: new Date(Date.now() + 5 * 60e3) });
      doc.codeHash = codeHash(doc._id, code);
      await doc.save();
      try {
        await sendSms(phone, `Navbatuz: kirish kodi ${code}. Kodni hech kimga bermang.`);
      } catch (e) {
        await doc.deleteOne();
        console.error('[sms]', e.message);
        throw new HttpError(502, "SMS yuborilmadi, birozdan keyin urinib ko'ring yoki Telegram orqali kiring");
      }
    } else {
      // takroriy so'rovlarni ham cheklash uchun bo'sh yozuv
      await AuthCode.create({ kind: 'sms', phone, expiresAt: new Date(Date.now() + 60e3) });
    }
    res.json({ ok: true, message: "Agar bu raqam Navbatuz'dagi biznesga ulangan bo'lsa, SMS kod yuborildi" });
  })
);

r.post(
  '/otp/verify',
  wrap(async (req, res) => {
    const { phone, code } = z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/, '6 xonali kod') }).parse(req.body);
    const doc = await AuthCode.findOne({ kind: 'sms', phone, codeHash: { $exists: true }, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
    if (!doc) throw new HttpError(400, "Kod noto'g'ri yoki eskirgan");
    await checkCode(doc, code);
    const user = await User.findById(doc.user);
    if (!user || user.blocked) throw new HttpError(403, 'Akkaunt topilmadi yoki bloklangan');
    setSession(res, user);
    res.json(await sessionInfo(user));
  })
);

r.get('/me', requireSession, wrap(async (req, res) => res.json(await sessionInfo(req.user))));

r.post('/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

export default r;

/** Bot: /start login_<token> — foydalanuvchiga kod yuboradi (bot.js chaqiradi) */
export async function issueLoginCode(token, telegramId) {
  const s = await AuthCode.findOne({ kind: 'tg_login', tokenHash: sha(token), expiresAt: { $gt: new Date() } });
  if (!s || (s.telegramId && s.telegramId !== String(telegramId))) return null;
  const code = newCode();
  s.telegramId = String(telegramId);
  s.codeHash = codeHash(s._id, code);
  s.attempts = 0;
  await s.save();
  return code;
}

