import { Booking, BLOCKING, Business, Client, Member, Notification, Staff, User } from './models/index.js';
import { bot, sendMessage, webAppButton } from './telegram.js';
import { bookingDetails, t } from './texts.js';
import { addMin, fmtDateTime, fmtTime, fromLocal, local, todayStr, addDays } from './time.js';

const MS_MIN = 60e3;
const enabled = () => !!bot.username;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadFull(id) {
  return Booking.findById(id)
    .populate('business', 'name address phone slug settings status')
    .populate('staff', 'name user')
    .populate('client', 'name phone')
    .populate('user', 'telegramId lang blocked');
}

async function adminUsers(businessId) {
  const ms = await Member.find({ business: businessId, role: { $in: ['owner', 'admin'] } }).populate('user', 'telegramId lang blocked');
  return ms.map((m) => m.user).filter(Boolean);
}

const usable = (u) => u && u.telegramId && !u.blocked;

async function enqueue(list) {
  if (!list.length) return;
  await Notification.insertMany(list.map((x) => ({ type: 'event', sendAt: new Date(), status: 'pending', ...x })));
  kick();
}

const clientLabel = (b, lang) => `${b.client?.name || '—'}${b.client?.phone ? `, ${b.client.phone}` : ''}${b.source === 'bot' ? t(lang).byClient : ''}`;

/**
 * Bron voqeasi bo'yicha xabarlar: mijoz, usta va biznes adminlariga (harakatni qilgan odamning o'ziga emas).
 * Matn shu paytda tayyorlanadi va navbatga qo'yiladi; yuborish navbat ishchisida.
 */
export async function onBookingEvent(booking, event, actor, extra = {}) {
  if (!enabled()) return;
  try {
    const b = await loadFull(booking._id);
    if (!b) return;
    const actorId = actor?._id ? String(actor._id) : null;
    const out = [];
    const seen = new Set();
    const push = (user, make, markup) => {
      if (!usable(user)) return;
      const key = String(user._id);
      if (seen.has(key)) return;
      seen.add(key);
      const lang = user.lang || 'uz';
      out.push({ user: user._id, booking: b._id, business: b.business._id, payload: { text: make(lang), ...(markup && { markup: markup(lang) }) } });
    };
    const myBtn = (lang) => {
      const btn = webAppButton(t(lang).btnMy, '/app/my');
      return btn ? { inline_keyboard: [[btn]] } : undefined;
    };
    const details = (lang) => bookingDetails(b, lang);
    const fromStr = (lang) => (extra.from ? fmtDateTime(extra.from, lang) : '');

    const staffUser = b.staff?.user ? await User.findById(b.staff.user).select('telegramId lang blocked') : null;
    const admins = await adminUsers(b.business._id);
    const team = [staffUser, ...admins].filter((u) => u && String(u._id) !== actorId);
    const client = b.user;

    if (event === 'created') {
      if (client) push(client, (l) => (b.source === 'admin' ? t(l).clientBookedByAdmin(details(l)) : t(l).clientBooked(details(l))), myBtn);
      team.forEach((u) => push(u, (l) => t(l).staffNew(clientLabel(b, l), details(l))));
    } else if (event === 'cancelled_client') {
      team.forEach((u) => push(u, (l) => t(l).staffCancelled(clientLabel(b, l), details(l))));
    } else if (event === 'cancelled_business') {
      if (client) push(client, (l) => t(l).clientCancelledByBiz(details(l), b.cancelReason));
      team.forEach((u) => push(u, (l) => t(l).staffCancelled(clientLabel(b, l), details(l))));
    } else if (event === 'rescheduled_client' || event === 'rescheduled_business') {
      if (event === 'rescheduled_business' && client) push(client, (l) => t(l).clientMovedByBiz(details(l), fromStr(l)), myBtn);
      // usta almashgan bo'lsa, oldingi ustaga ham xabar
      if (extra.fromStaff && String(extra.fromStaff) !== String(b.staff?._id)) {
        const prev = await Staff.findById(extra.fromStaff).populate('user', 'telegramId lang blocked');
        if (prev?.user && String(prev.user._id) !== actorId) push(prev.user, (l) => t(l).staffMovedAway(clientLabel(b, l), details(l)));
      }
      team.forEach((u) => push(u, (l) => t(l).staffMoved(clientLabel(b, l), details(l), fromStr(l))));
    }
    await enqueue(out);
  } catch (e) {
    console.error('[notify] event:', e.message);
  }
}

/** Eslatmalar: 1 soat oldin (har doim) va 24 soat oldin (biznes yoqqan bo'lsa). Ko'chirilsa — vaqti yangilanadi. */
export async function scheduleReminders(booking, business, now = new Date()) {
  const plan = [
    ['reminder_1h', addMin(booking.startsAt, -60), 10],
    ['reminder_24h', addMin(booking.startsAt, -24 * 60), 60],
  ];
  for (const [type, sendAt, minAheadMin] of plan) {
    const key = `${type}:${booking._id}`;
    const wanted =
      booking.status === 'confirmed' &&
      booking.user &&
      (type === 'reminder_1h' || business.settings?.remind24h) &&
      sendAt.getTime() > now.getTime() + minAheadMin * MS_MIN; // bron hozirgina qilingan bo'lsa, darhol eslatma shart emas
    if (wanted) {
      await Notification.updateOne(
        { dedupeKey: key },
        { $set: { type, booking: booking._id, user: booking.user, business: business._id, sendAt, status: 'pending', attempts: 0, sentAt: null, error: null } },
        { upsert: true }
      );
    } else {
      await Notification.updateOne({ dedupeKey: key, status: 'pending' }, { $set: { status: 'cancelled' } });
    }
  }
}

export const cancelReminders = (bookingId) =>
  Notification.updateMany({ booking: bookingId, type: { $in: ['reminder_1h', 'reminder_24h'] }, status: 'pending' }, { $set: { status: 'cancelled' } });

/** Bitta xabarni yuboradi. false — yuborish kerak emas (bron bekor qilingan, foydalanuvchi o'chgan) */
async function deliver(n, now) {
  const user = await User.findById(n.user).select('telegramId lang blocked');
  if (!usable(user)) return false;
  const lang = user.lang || 'uz';
  if (n.type === 'reminder_1h' || n.type === 'reminder_24h') {
    const b = await loadFull(n.booking);
    if (!b || b.status !== 'confirmed' || b.startsAt <= now || b.business?.status !== 'active') return false;
    const T = t(lang);
    const text = n.type === 'reminder_1h' ? T.remind1h(bookingDetails(b, lang)) : T.remind24h(bookingDetails(b, lang));
    await sendMessage(user.telegramId, text, { reply_markup: { inline_keyboard: [[{ text: T.btnComing, callback_data: `ok:${b._id}` }, { text: T.btnCancel, callback_data: `cx:${b._id}` }]] } });
    return true;
  }
  await sendMessage(user.telegramId, n.payload?.text || '', n.payload?.markup ? { reply_markup: n.payload.markup } : {});
  return true;
}

/** Navbatdagi vaqti kelgan xabarlarni yuboradi: sekundiga 25 tadan oshmasdan (Telegram cheklovi) */
async function runQueue(now) {
  let sent = 0;
  for (let i = 0; i < 500; i++) {
    const n = await Notification.findOneAndUpdate(
      { status: 'pending', sendAt: { $lte: new Date(Math.max(now.getTime(), Date.now())) } },
      { $set: { status: 'sending' }, $inc: { attempts: 1 } },
      { sort: { sendAt: 1 }, returnDocument: 'after' }
    );
    if (!n) break;
    try {
      const ok = await deliver(n, now);
      n.status = ok ? 'sent' : 'cancelled';
      if (ok) {
        n.sentAt = new Date();
        sent++;
      }
    } catch (e) {
      n.error = e.message;
      if (e.permanent || n.attempts >= 3) n.status = 'failed';
      else {
        n.status = 'pending';
        n.sendAt = new Date(Date.now() + 2 ** n.attempts * MS_MIN);
      }
    }
    await n.save();
    await sleep(40);
  }
  return sent;
}

// Navbat ishchisi bitta: chaqiruvlar ketma-ket bajariladi (bir xabar ikki marta yuborilmaydi)
let chain = Promise.resolve();
export function processQueue(now = new Date()) {
  if (!enabled()) return Promise.resolve(0);
  const run = chain.then(() => runQueue(now));
  chain = run.catch(() => {});
  return run;
}

let kicked = false;
/** Yangi xabar navbatga qo'yilganda — darhol (keyingi daqiqani kutmasdan) yuborish */
export function kick() {
  if (!enabled() || kicked) return;
  kicked = true;
  setImmediate(() => {
    kicked = false;
    processQueue().catch((e) => console.error('[notify] queue:', e.message));
  });
}

/** Kun o'tgach, belgilanmay qolgan bronlar avtomatik "Keldi" bo'ladi (admin kun davomida "Kelmadi"ni belgilashi mumkin) */
export async function autoArrive(now = new Date()) {
  const list = await Booking.find({ status: 'confirmed', startsAt: { $lt: fromLocal(todayStr(now), 0) } }).select('_id client').limit(1000);
  for (const b of list) {
    const r = await Booking.updateOne({ _id: b._id, status: 'confirmed' }, { $set: { status: 'arrived' }, $push: { history: { action: 'auto_arrived' } } });
    if (r.modifiedCount) await Client.updateOne({ _id: b.client }, { $inc: { visits: 1 } });
  }
  return list.length;
}

/** Har kuni 08:00 (Toshkent): usta — o'z bronlari, ega va admin — butun biznes bo'yicha kunlik ro'yxat */
export async function runDigest(now = new Date()) {
  if (!enabled()) return 0;
  const l = local(now);
  if (l.minutes < 8 * 60 || l.minutes >= 12 * 60) return 0;
  const from = fromLocal(l.date, 0);
  const to = fromLocal(addDays(l.date, 1), 0);
  const bookings = await Booking.find({ status: { $in: BLOCKING }, startsAt: { $gte: from, $lt: to } })
    .sort({ startsAt: 1 })
    .populate('staff', 'name user')
    .populate('client', 'name phone')
    .lean();
  const byBiz = new Map();
  for (const b of bookings) {
    const k = String(b.business);
    if (!byBiz.has(k)) byBiz.set(k, []);
    byBiz.get(k).push(b);
  }
  let made = 0;
  for (const [bizId, list] of byBiz) {
    const biz = await Business.findOne({ _id: bizId, status: 'active' }).select('name');
    if (!biz) continue;
    const line = (b, lang, withStaff) => `${fmtTime(b.startsAt)} — ${b.serviceName?.[lang] || b.serviceName?.uz}, ${b.client?.name || '—'}${withStaff ? ` (${b.staff?.name})` : ''}`;
    const targets = new Map(); // userId -> { user, items, withStaff }
    for (const u of await adminUsers(bizId)) if (usable(u)) targets.set(String(u._id), { user: u, items: list, withStaff: true });
    for (const b of list) {
      const uid = b.staff?.user && String(b.staff.user);
      if (!uid || targets.get(uid)?.withStaff) continue;
      if (!targets.has(uid)) {
        const u = await User.findById(uid).select('telegramId lang blocked');
        if (!usable(u)) continue;
        targets.set(uid, { user: u, items: [], withStaff: false });
      }
      targets.get(uid).items.push(b);
    }
    for (const [uid, x] of targets) {
      const lang = x.user.lang || 'uz';
      const text = t(lang).digest(biz.name, x.items.length, x.items.map((b) => line(b, lang, x.withStaff)).join('\n'));
      const r = await Notification.updateOne(
        { dedupeKey: `digest:${bizId}:${uid}:${l.date}` },
        { $setOnInsert: { type: 'digest', user: uid, business: bizId, sendAt: now, status: 'pending', payload: { text } } },
        { upsert: true }
      );
      made += r.upsertedCount || 0;
    }
  }
  if (made) kick();
  return made;
}

let lastDigest = '';
export async function tick(now = new Date()) {
  // ishchi to'xtab qolgan (server qayta ishga tushgan) xabarlarni navbatga qaytaramiz
  await Notification.updateMany({ status: 'sending', updatedAt: { $lt: new Date(now.getTime() - 5 * MS_MIN) } }, { $set: { status: 'pending' } });
  await autoArrive(now);
  const today = todayStr(now);
  if (lastDigest !== today && local(now).minutes >= 8 * 60) {
    await runDigest(now);
    lastDigest = today;
  }
  await processQueue(now);
}

/** Har daqiqa: eslatmalar, kunlik ro'yxat, kun yakuni */
export function startScheduler() {
  const run = () => tick().catch((e) => console.error('[scheduler]', e.message));
  const first = setTimeout(run, 5e3);
  const every = setInterval(run, 60e3);
  first.unref?.();
  every.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}
