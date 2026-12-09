import { AuthCode, BLOCKING, Booking, Business, Client, Member, Notification, Staff, User } from './models/index.js';
import { appUrl, botLink, esc, hasHttps, sendMessage, tg, webAppButton } from './telegram.js';
import { CATEGORY_KEYS, categoryName, t } from './texts.js';
import { upsertTgUser } from './middleware/auth.js';
import { normalizePhone } from './middleware/util.js';
import { cancelBooking, clientCanChange } from './bookings.js';
import { createBusinessFor } from './routes/admin.js';
import { issueLoginCode, sha } from './routes/auth.js';
import { addDays, fmtDateTime, fmtTime, fromLocal, todayStr } from './time.js';

const both = (key) => [t('uz')[key], t('ru')[key]];
const is = (text, key) => both(key).includes(text);

/** Bosh menyu (pastki klaviatura) */
async function mainKeyboard(user) {
  const T = t(user.lang);
  const isStaff = await Staff.exists({ user: user._id, archived: false });
  const isManager = await Member.exists({ user: user._id, role: { $in: ['owner', 'admin'] } });
  const rows = [isStaff ? [T.btnMy, T.btnDay] : [T.btnMy], [T.btnAddBiz, T.btnLang]];
  if (isManager) rows[1].unshift(T.btnPanel);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
}

const panelUrl = () => appUrl('/panel');

async function setState(user, state) {
  user.botState = state;
  user.markModified('botState');
  await user.save();
}

/* ---------- birinchi kirish: til → rozilik → (bron uchun) telefon ---------- */
async function askLang(chatId) {
  return sendMessage(chatId, t('uz').chooseLang, { reply_markup: { inline_keyboard: [[{ text: "🇺🇿 O'zbekcha", callback_data: 'lang:uz' }, { text: '🇷🇺 Русский', callback_data: 'lang:ru' }]] } });
}

async function ensureReady(user, chatId, pending, { consent = true, phone = false } = {}) {
  const T = t(user.lang);
  if (!user.lang) {
    await setState(user, { pending });
    await askLang(chatId);
    return false;
  }
  if (consent && !user.consentAt) {
    await setState(user, { pending });
    await sendMessage(chatId, T.consent(appUrl('/privacy')), { reply_markup: { inline_keyboard: [[{ text: `✅ ${T.agree}`, callback_data: 'consent' }]] } });
    return false;
  }
  if (phone && !user.phone) {
    await setState(user, { pending });
    await sendMessage(chatId, T.askPhone, { reply_markup: { keyboard: [[{ text: T.sharePhone, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
    return false;
  }
  return true;
}

async function resume(user, chatId) {
  const pending = user.botState?.pending;
  await setState(user, null);
  if (pending?.kind === 'start') return runStart(user, chatId, pending.param || '');
  if (pending?.kind === 'add_business') return startAddBusiness(user, chatId);
  return showMenu(user, chatId);
}

async function showMenu(user, chatId) {
  const T = t(user.lang);
  return sendMessage(chatId, T.menu, { reply_markup: await mainKeyboard(user) });
}

/* ---------- /start <param> ---------- */
async function runStart(user, chatId, param) {
  const T = t(user.lang);
  if (param.startsWith('login_')) {
    const code = await issueLoginCode(param.slice(6), user.telegramId);
    return sendMessage(chatId, code ? T.loginCode(code) : T.loginExpired);
  }
  if (param.startsWith('inv_')) {
    if (!(await ensureReady(user, chatId, { kind: 'start', param }))) return;
    return acceptInvite(user, chatId, param.slice(4));
  }
  if (param) {
    if (!(await ensureReady(user, chatId, { kind: 'start', param }, { phone: true }))) return;
    return showBusiness(user, chatId, param);
  }
  if (!user.lang) {
    await setState(user, { pending: { kind: 'start', param: '' } });
    return askLang(chatId);
  }
  return showMenu(user, chatId);
}

async function showBusiness(user, chatId, slug) {
  const T = t(user.lang);
  const b = await Business.findOne({ slug: slug.toLowerCase(), status: 'active' });
  if (!b) return sendMessage(chatId, T.noBusiness, { reply_markup: await mainKeyboard(user) });
  const book = webAppButton(T.book, `/app?b=${encodeURIComponent(b.slug)}`);
  const my = webAppButton(T.btnMy, '/app/my');
  if (book) return sendMessage(chatId, T.bizCard(b), { reply_markup: { inline_keyboard: [[book], [my]] } });
  return sendMessage(chatId, `${T.bizCard(b)}\n\n${T.devLink(appUrl(`/app?b=${encodeURIComponent(b.slug)}`))}`);
}

async function acceptInvite(user, chatId, token) {
  const T = t(user.lang);
  const inv = await AuthCode.findOne({ kind: 'invite', tokenHash: sha(token), expiresAt: { $gt: new Date() } });
  const biz = inv && (await Business.findOne({ _id: inv.business, status: 'active' }));
  if (!inv || !biz) return sendMessage(chatId, T.inviteBad);
  const member = await Member.findOne({ business: biz._id, user: user._id });
  if (inv.role === 'staff') {
    const staff = await Staff.findOne({ _id: inv.staff, business: biz._id, archived: false });
    if (!staff) return sendMessage(chatId, T.inviteBad);
    staff.user = user._id;
    await staff.save();
    if (!member) await Member.create({ business: biz._id, user: user._id, role: 'staff' });
    await inv.deleteOne();
    return sendMessage(chatId, T.inviteStaffOk(biz.name, staff.name), { reply_markup: await mainKeyboard(user) });
  }
  if (!member) await Member.create({ business: biz._id, user: user._id, role: 'admin' });
  else if (member.role === 'staff') {
    member.role = 'admin';
    await member.save();
  }
  await inv.deleteOne();
  return sendMessage(chatId, T.inviteAdminOk(biz.name) + panelUrl(), { reply_markup: await mainKeyboard(user) });
}

/* ---------- "Biznes qo'shish": 4 ta savol ---------- */
async function startAddBusiness(user, chatId) {
  if (!(await ensureReady(user, chatId, { kind: 'add_business' }))) return;
  await setState(user, { step: 'biz_name', data: {} });
  return sendMessage(chatId, t(user.lang).bizAskName, { reply_markup: { remove_keyboard: true } });
}

async function onBizStep(user, chatId, m) {
  const T = t(user.lang);
  const st = user.botState;
  const text = (m.text || '').trim();
  if (st.step === 'biz_name') {
    if (text.length < 2 || text.length > 80) return sendMessage(chatId, T.bizTooShort);
    await setState(user, { step: 'biz_category', data: { name: text } });
    const rows = [];
    for (let i = 0; i < CATEGORY_KEYS.length; i += 2) rows.push(CATEGORY_KEYS.slice(i, i + 2).map((k) => ({ text: categoryName(k, user.lang), callback_data: `cat:${k}` })));
    return sendMessage(chatId, T.bizAskCategory, { reply_markup: { inline_keyboard: rows } });
  }
  if (st.step === 'biz_category') return sendMessage(chatId, T.bizAskCategory);
  if (st.step === 'biz_address') {
    if (text.length < 3 || text.length > 200) return sendMessage(chatId, T.bizTooShort);
    await setState(user, { step: 'biz_phone', data: { ...st.data, address: text } });
    return sendMessage(chatId, T.bizAskPhone, { reply_markup: { keyboard: [[{ text: T.sharePhone, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
  }
  if (st.step === 'biz_phone') {
    const own = m.contact && String(m.contact.user_id) === String(m.from.id);
    const phone = normalizePhone(m.contact ? m.contact.phone_number : text);
    if (!phone) return sendMessage(chatId, T.bizBadPhone);
    if (own && !user.phone) user.phone = phone;
    const data = { ...st.data, phone };
    user.botState = null;
    user.markModified('botState');
    await user.save();
    const b = await createBusinessFor(user, data);
    return sendMessage(chatId, T.bizCreated(b, botLink(b.slug), panelUrl()), { reply_markup: await mainKeyboard(user) });
  }
  await setState(user, null);
  return showMenu(user, chatId);
}

/* ---------- mijoz: bronlarim; usta: mening kunim ---------- */
async function myBookings(user, chatId) {
  const T = t(user.lang);
  const list = await Booking.find({ user: user._id, status: 'confirmed', startsAt: { $gte: new Date() } }).sort({ startsAt: 1 }).limit(10).populate('business', 'name').populate('staff', 'name');
  const btn = webAppButton(T.btnMy, '/app/my');
  const markup = btn ? { reply_markup: { inline_keyboard: [[btn]] } } : {};
  if (!list.length) return sendMessage(chatId, T.myEmpty, markup);
  const lines = list.map((b) => `• ${fmtDateTime(b.startsAt, user.lang)} — ${esc(b.serviceName?.[user.lang] || b.serviceName?.uz)}, ${esc(b.staff?.name)} (${esc(b.business?.name)})`);
  return sendMessage(chatId, `${T.myTitle}\n\n${lines.join('\n')}\n\n${T.myOpen}${btn ? '' : `\n${appUrl('/app/my')}`}`, markup);
}

async function myDay(user, chatId) {
  const T = t(user.lang);
  const staff = await Staff.find({ user: user._id, archived: false }).populate('business', 'name status');
  const active = staff.filter((s) => s.business?.status === 'active');
  if (!active.length) return sendMessage(chatId, T.notStaff);
  const today = todayStr();
  const list = await Booking.find({ staff: { $in: active.map((s) => s._id) }, status: { $in: BLOCKING }, startsAt: { $gte: fromLocal(today, 0), $lt: fromLocal(addDays(today, 2), 0) } })
    .sort({ startsAt: 1 })
    .populate('client', 'name phone');
  if (!list.length) return sendMessage(chatId, T.dayEmpty);
  const multi = new Set(active.map((s) => String(s.business._id))).size > 1;
  const bizName = new Map(active.map((s) => [String(s._id), s.business.name]));
  const out = [];
  for (const [label, d] of [[T.today, today], [T.tomorrow, addDays(today, 1)]]) {
    const day = list.filter((b) => todayStr(b.startsAt) === d);
    if (!day.length) continue;
    out.push(T.dayTitle(`${label} (${day.length})`));
    for (const b of day) out.push(`${fmtTime(b.startsAt)} — ${esc(b.serviceName?.[user.lang] || b.serviceName?.uz)}, ${esc(b.client?.name || '—')}${b.client?.phone ? ` ${esc(b.client.phone)}` : ''}${multi ? ` · ${esc(bizName.get(String(b.staff)))}` : ''}`);
    out.push('');
  }
  return sendMessage(chatId, out.join('\n').trim());
}

/* ---------- ma'lumotlarni o'chirish ---------- */
async function deleteMe(user, chatId) {
  const T = t(user.lang);
  if (await Member.exists({ user: user._id, role: 'owner' })) {
    const owned = await Member.find({ user: user._id, role: 'owner' }).populate('business', 'status');
    if (owned.some((m) => m.business && m.business.status !== 'deleted')) return sendMessage(chatId, T.deleteOwner);
  }
  const future = await Booking.find({ user: user._id, status: 'confirmed', startsAt: { $gt: new Date() } });
  for (const b of future) {
    const business = await Business.findById(b.business);
    if (business) await cancelBooking({ booking: b, business, by: 'client', actor: user, reason: "Mijoz ma'lumotlarini o'chirdi" }).catch(() => {});
  }
  await Client.updateMany({ user: user._id }, { $set: { name: "O'chirilgan mijoz", phone: '', note: '' }, $unset: { user: 1 } });
  await Booking.updateMany({ user: user._id }, { $unset: { user: 1 } });
  await Staff.updateMany({ user: user._id }, { $unset: { user: 1 } });
  await Member.deleteMany({ user: user._id });
  await Notification.deleteMany({ user: user._id });
  await AuthCode.deleteMany({ $or: [{ user: user._id }, { telegramId: user.telegramId }] });
  await User.deleteOne({ _id: user._id });
  return sendMessage(chatId, T.deleteDone, { reply_markup: { remove_keyboard: true } });
}

/* ---------- inline tugmalar ---------- */
async function onCallback(q) {
  const data = q.data || '';
  const chatId = q.message?.chat?.id;
  const user = await upsertTgUser(q.from);
  await tg('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
  if (!chatId || user.blocked) return;
  const T = () => t(user.lang);
  const clearButtons = () => tg('editMessageReplyMarkup', { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});

  if (data.startsWith('lang:')) {
    user.lang = data.slice(5) === 'ru' ? 'ru' : 'uz';
    await user.save();
    await clearButtons();
    return resume(user, chatId);
  }
  if (data === 'consent') {
    user.consentAt = user.consentAt || new Date();
    await user.save();
    await clearButtons();
    return resume(user, chatId);
  }
  if (data.startsWith('cat:') && user.botState?.step === 'biz_category') {
    const category = CATEGORY_KEYS.includes(data.slice(4)) ? data.slice(4) : 'other';
    await setState(user, { step: 'biz_address', data: { ...user.botState.data, category } });
    await clearButtons();
    return sendMessage(chatId, `${categoryName(category, user.lang)} ✓\n\n${T().bizAskAddress}`);
  }
  if (data === 'noop') return clearButtons();
  if (data === 'del:yes') {
    await clearButtons();
    return deleteMe(user, chatId);
  }

  // Eslatmadagi tugmalar: ok — "Kelaman", cx — "Bekor qilish" (so'raladi), cy — tasdiq, cn — qaytish
  const m = data.match(/^(ok|cx|cy|cn):([a-f\d]{24})$/);
  if (!m) return;
  const [, act, id] = m;
  const b = await Booking.findOne({ _id: id, user: user._id });
  if (!b || b.status !== 'confirmed' || b.startsAt <= new Date()) {
    await clearButtons();
    return sendMessage(chatId, T().notActive);
  }
  const mid = q.message.message_id;
  if (act === 'ok') {
    b.clientConfirmedAt = new Date();
    await b.save();
    await clearButtons();
    return sendMessage(chatId, T().thanksComing);
  }
  if (act === 'cx') {
    return tg('editMessageReplyMarkup', { chat_id: chatId, message_id: mid, reply_markup: { inline_keyboard: [[{ text: T().yesCancel, callback_data: `cy:${id}` }, { text: T().no, callback_data: `cn:${id}` }]] } }).catch(() => {});
  }
  if (act === 'cn') {
    return tg('editMessageReplyMarkup', { chat_id: chatId, message_id: mid, reply_markup: { inline_keyboard: [[{ text: T().btnComing, callback_data: `ok:${id}` }, { text: T().btnCancel, callback_data: `cx:${id}` }]] } }).catch(() => {});
  }
  if (act === 'cy') {
    const business = await Business.findById(b.business);
    if (!business) return;
    // Eslatmadan bekor qilish muddat o'tgan bo'lsa ham qabul qilinadi: biznes uchun bu kelmay qolishdan yaxshiroq.
    // Bunday bekor qilish tarixda "late" deb belgilanadi.
    await cancelBooking({ booking: b, business, by: 'client', actor: user, late: !clientCanChange(b, business) });
    await clearButtons();
    return sendMessage(chatId, T().cancelDone);
  }
}

/** Bitta Telegram yangilanishini qayta ishlaydi (webhook va polling uchun umumiy) */
export async function handleUpdate(update) {
  if (update.callback_query) return onCallback(update.callback_query);
  const m = update.message;
  if (!m || m.chat?.type !== 'private' || !m.from || m.from.is_bot) return;
  const user = await upsertTgUser(m.from);
  if (user.blocked) return;
  const chatId = m.chat.id;
  const T = t(user.lang);
  const text = (m.text || '').trim();

  if (text === '/cancel' || text.startsWith('/start')) {
    if (user.botState?.step) await setState(user, null);
  }

  // Kontakt: telefon saqlanadi (faqat o'zining kontakti)
  if (m.contact && user.botState?.step !== 'biz_phone') {
    if (String(m.contact.user_id) !== String(m.from.id)) return sendMessage(chatId, T.notOwnContact);
    user.phone = normalizePhone(m.contact.phone_number) || user.phone;
    await user.save();
    await Client.updateMany({ user: user._id }, { $set: { phone: user.phone } });
    if (user.botState?.pending) {
      await sendMessage(chatId, T.phoneSaved, { reply_markup: await mainKeyboard(user) });
      return resume(user, chatId);
    }
    return sendMessage(chatId, T.phoneSaved, { reply_markup: await mainKeyboard(user) });
  }

  if (user.botState?.step) return onBizStep(user, chatId, m);

  const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{1,64}))?$/);
  if (start) return runStart(user, chatId, start[1] || '');
  if (text === '/my' || is(text, 'btnMy')) return myBookings(user, chatId);
  if (text === '/day' || is(text, 'btnDay')) return myDay(user, chatId);
  if (text === '/add_business' || is(text, 'btnAddBiz')) return startAddBusiness(user, chatId);
  if (text === '/lang' || is(text, 'btnLang')) return askLang(chatId);
  if (text === '/panel' || is(text, 'btnPanel')) {
    const markup = hasHttps() ? { reply_markup: { inline_keyboard: [[{ text: T.btnPanel, url: panelUrl() }]] } } : {};
    return sendMessage(chatId, panelUrl(), markup);
  }
  if (text === '/delete_me') {
    return sendMessage(chatId, T.deleteAsk, { reply_markup: { inline_keyboard: [[{ text: T.deleteYes, callback_data: 'del:yes' }, { text: T.no, callback_data: 'noop' }]] } });
  }
  if (!user.lang) {
    await setState(user, { pending: { kind: 'start', param: '' } });
    return askLang(chatId);
  }
  return showMenu(user, chatId);
}
