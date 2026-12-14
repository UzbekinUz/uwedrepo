import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { AuthCode, BLOCKING, Booking, Business, CATEGORIES, Client, Member, Service, Staff, STATUSES } from '../models/index.js';
import { isSuperAdmin, requireMember, requireSession } from '../middleware/auth.js';
import { escapeRegex, HttpError, normalizePhone, wrap } from '../middleware/util.js';
import { cancelBooking, createBooking, rescheduleBooking, setAttendance } from '../bookings.js';
import { findSlots } from '../slots.js';
import { addDays, fromLocal, isDateStr, local, todayStr, toMin } from '../time.js';
import { botLink } from '../telegram.js';
import { adminBookingView, isValidSlug, objectId, slotView, uniqueSlug, userName } from '../views.js';
import { sha } from './auth.js';

const r = Router();
r.use(requireSession);

/* ---------- validatsiya ---------- */
/** PATCH: faqat yuborilgan maydonlar. zod 4 da .partial() ichidagi .default() qiymatlari ham qo'llanadi —
 *  ularni olib tashlamasak, yuborilmagan maydonlar standart qiymatga qaytib qoladi. */
const parsePatch = (schema, body) => {
  const data = schema.partial().parse(body ?? {});
  return Object.fromEntries(Object.entries(data).filter(([k]) => body && Object.hasOwn(body, k)));
};
const hhmm = z.string().regex(/^([01]\d|2[0-3]):(00|15|30|45)$|^24:00$/, 'Vaqt HH:MM, 15 daqiqalik qadamda');
const phoneOpt = z.string().max(30).transform((v, ctx) => {
  if (!v.trim()) return '';
  const p = normalizePhone(v);
  if (!p) ctx.addIssue({ code: 'custom', message: "Telefon raqam noto'g'ri" });
  return p;
});
const httpsUrl = z.union([z.literal(''), z.string().url().max(500).refine((u) => u.startsWith('https://'), 'Faqat https havola')]);

const businessCreate = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum(CATEGORIES).default('other'),
  address: z.string().trim().max(200).default(''),
  phone: phoneOpt.default(''),
});
const businessPatch = z
  .object({
    name: z.string().trim().min(2).max(80),
    category: z.enum(CATEGORIES),
    address: z.string().trim().max(200),
    landmark: z.string().trim().max(200),
    phone: phoneOpt,
    logoUrl: httpsUrl,
    slug: z.string().trim().toLowerCase().refine(isValidSlug, "Havola nomi: 3–40 ta kichik lotin harfi, raqam yoki tire"),
    location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullable(),
    settings: z
      .object({
        slotStepMin: z.union([z.literal(15), z.literal(30)]),
        cancelHours: z.number().int().min(0).max(24),
        minLeadMin: z.number().int().min(0).max(1440).refine((v) => v % 15 === 0, "15 daqiqaga karrali bo'lsin"),
        maxDaysAhead: z.number().int().min(7).max(60),
        remind24h: z.boolean(),
      })
      .partial(),
  })
  .partial();

const serviceBody = z.object({
  nameUz: z.string().trim().min(1).max(80),
  nameRu: z.string().trim().max(80).default(''),
  category: z.string().trim().max(40).default(''),
  durationMin: z.number().int().min(5).max(600).refine((v) => v % 5 === 0, "5 daqiqaga karrali bo'lsin"),
  bufferMin: z.number().int().min(0).max(120).refine((v) => v % 5 === 0, "5 daqiqaga karrali bo'lsin").default(0),
  price: z.number().int().min(0).max(100_000_000).default(0),
  isActive: z.boolean().default(true),
  sort: z.number().int().default(0),
});

const hoursBody = z
  .array(
    z.object({
      day: z.number().int().min(1).max(7),
      from: hhmm,
      to: hhmm,
      breaks: z.array(z.object({ from: hhmm, to: hhmm })).max(5).default([]),
    })
  )
  .max(7)
  .superRefine((rows, ctx) => {
    const days = new Set();
    rows.forEach((h, i) => {
      if (days.has(h.day)) ctx.addIssue({ code: 'custom', path: [i, 'day'], message: 'Har kun bir marta' });
      days.add(h.day);
      if (toMin(h.from) >= toMin(h.to)) ctx.addIssue({ code: 'custom', path: [i], message: 'Boshlanish tugashdan oldin bo\'lsin' });
      h.breaks.forEach((b, j) => {
        if (toMin(b.from) >= toMin(b.to) || toMin(b.from) < toMin(h.from) || toMin(b.to) > toMin(h.to)) ctx.addIssue({ code: 'custom', path: [i, 'breaks', j], message: 'Tanaffus ish vaqti ichida bo\'lsin' });
      });
    });
  });

const dateStr = z.string().refine(isDateStr, "Sana YYYY-MM-DD");
const timeOffBody = z
  .array(z.object({ from: dateStr, to: dateStr, note: z.string().trim().max(100).default('') }))
  .max(100)
  .refine((rows) => rows.every((x) => x.from <= x.to), 'Boshlanish sanasi tugashdan oldin bo\'lsin');

const staffBody = z.object({
  name: z.string().trim().min(1).max(60),
  photoUrl: httpsUrl.default(''),
  services: z.array(objectId).max(200).default([]),
  isActive: z.boolean().default(true),
  sort: z.number().int().default(0),
  workingHours: hoursBody.optional(),
});

/** Standart grafik: dushanba–shanba 09:00–19:00, 13:00–14:00 tushlik */
const defaultHours = () => [1, 2, 3, 4, 5, 6].map((day) => ({ day, from: '09:00', to: '19:00', breaks: [{ from: '13:00', to: '14:00' }] }));

async function ownServices(business, ids) {
  const uniq = [...new Set(ids)];
  const n = await Service.countDocuments({ _id: { $in: uniq }, business: business._id, archived: false });
  if (n !== uniq.length) throw new HttpError(400, 'Xizmatlar ro\'yxati noto\'g\'ri');
  return uniq;
}

/* ---------- biznes yaratish (panel orqali; bot orqali ham mumkin) ---------- */
export async function createBusinessFor(user, data) {
  const b = await Business.create({ ...data, slug: await uniqueSlug(data.name), owner: user._id });
  await Member.create({ business: b._id, user: user._id, role: 'owner' });
  return b;
}

r.post(
  '/businesses',
  wrap(async (req, res) => {
    const data = businessCreate.parse(req.body);
    const owned = await Member.countDocuments({ user: req.user._id, role: 'owner' });
    if (owned >= 5) throw new HttpError(400, "Bitta akkauntga ko'pi bilan 5 ta biznes");
    const b = await createBusinessFor(req.user, data);
    res.status(201).json({ business: { id: b._id, name: b.name, slug: b.slug } });
  })
);

/* ================= /b/:bid — bitta biznes ichida (a'zolik har so'rovda tekshiriladi) ================= */
const b = Router({ mergeParams: true });
r.use('/b/:bid', b);
const manager = requireMember('owner', 'admin');
const anyMember = requireMember('owner', 'admin', 'staff');
const owner = requireMember('owner');

const fullBusiness = (biz) => ({
  id: biz._id,
  slug: biz.slug,
  name: biz.name,
  category: biz.category,
  address: biz.address,
  landmark: biz.landmark,
  location: biz.location?.lat != null ? biz.location : null,
  phone: biz.phone,
  logoUrl: biz.logoUrl,
  status: biz.status,
  settings: biz.settings,
  link: botLink(biz.slug),
});

b.get(
  '/',
  anyMember,
  wrap(async (req, res) => {
    const biz = req.business;
    const [services, staff, staffWithHours, myStaff] = await Promise.all([
      Service.countDocuments({ business: biz._id, archived: false }),
      Staff.countDocuments({ business: biz._id, archived: false }),
      Staff.countDocuments({ business: biz._id, archived: false, 'workingHours.0': { $exists: true } }),
      Staff.find({ business: biz._id, user: req.user._id, archived: false }).select('_id'),
    ]);
    res.json({ business: fullBusiness(biz), role: req.role, setup: { services, staff, staffWithHours }, myStaff: myStaff.map((s) => s._id) });
  })
);

b.patch(
  '/',
  manager,
  wrap(async (req, res) => {
    const data = businessPatch.parse(req.body);
    const biz = req.business;
    if (data.slug && data.slug !== biz.slug && (await Business.exists({ slug: data.slug }))) throw new HttpError(409, 'Bu havola nomi band');
    const { settings, ...rest } = data;
    Object.assign(biz, rest);
    if (settings) Object.assign(biz.settings, settings);
    await biz.save();
    res.json({ business: fullBusiness(biz) });
  })
);

// Biznesni o'chirish (faqat ega): kelgusi bronlar bekor qilinadi va mijozlarga xabar boradi
b.delete(
  '/',
  owner,
  wrap(async (req, res) => {
    const { confirm } = z.object({ confirm: z.string() }).parse(req.body || {});
    if (confirm !== req.business.slug) throw new HttpError(400, "Tasdiqlash uchun biznes havola nomini kiriting");
    const future = await Booking.find({ business: req.business._id, status: 'confirmed', startsAt: { $gt: new Date() } });
    for (const bk of future) await cancelBooking({ booking: bk, business: req.business, by: 'business', actor: req.user, reason: 'Biznes ishini to\'xtatdi' }).catch(() => {});
    req.business.status = 'deleted';
    req.business.slug = `deleted-${req.business._id}`;
    await req.business.save();
    res.json({ ok: true, cancelled: future.length });
  })
);

/* ---------- xizmatlar ---------- */
const serviceView = (s) => ({ id: s._id, nameUz: s.nameUz, nameRu: s.nameRu, category: s.category, durationMin: s.durationMin, bufferMin: s.bufferMin, price: s.price, isActive: s.isActive, sort: s.sort });

b.get(
  '/services',
  anyMember,
  wrap(async (req, res) => {
    const list = await Service.find({ business: req.business._id, archived: false }).sort({ sort: 1, createdAt: 1 });
    res.json({ services: list.map(serviceView) });
  })
);

b.post(
  '/services',
  manager,
  wrap(async (req, res) => {
    const data = serviceBody.parse(req.body);
    if ((await Service.countDocuments({ business: req.business._id, archived: false })) >= 200) throw new HttpError(400, "Xizmatlar soni chegarasi: 200");
    const s = await Service.create({ ...data, business: req.business._id });
    // Yangi xizmatni hamma faol ustaga biriktiramiz (keyin "Xodimlar"da o'zgartiriladi) — 1 ta usta bo'lsa, qo'shimcha qadam kerak emas
    await Staff.updateMany({ business: req.business._id, archived: false }, { $addToSet: { services: s._id } });
    res.status(201).json({ service: serviceView(s) });
  })
);

async function ownService(req) {
  const s = await Service.findOne({ _id: objectId.parse(req.params.id), business: req.business._id, archived: false });
  if (!s) throw new HttpError(404, 'Xizmat topilmadi');
  return s;
}

b.patch(
  '/services/:id',
  manager,
  wrap(async (req, res) => {
    const s = await ownService(req);
    Object.assign(s, parsePatch(serviceBody, req.body));
    await s.save();
    res.json({ service: serviceView(s) });
  })
);

// O'chirish: bronlar tarixi saqlanishi uchun arxivlanadi; mavjud bronlar o'z kuchida qoladi
b.delete(
  '/services/:id',
  manager,
  wrap(async (req, res) => {
    const s = await ownService(req);
    s.archived = true;
    s.isActive = false;
    await s.save();
    await Staff.updateMany({ business: req.business._id }, { $pull: { services: s._id } });
    res.json({ ok: true });
  })
);

/* ---------- xodimlar, grafik, dam olish kunlari ---------- */
const staffView = (s) => ({
  id: s._id,
  name: s.name,
  photoUrl: s.photoUrl,
  services: (s.services || []).map(String),
  workingHours: s.workingHours,
  timeOff: (s.timeOff || []).map((x) => ({ id: x._id, from: x.from, to: x.to, note: x.note })),
  isActive: s.isActive,
  sort: s.sort,
  linked: !!s.user,
  linkedName: s.user?._id ? userName(s.user) : undefined,
});

b.get(
  '/staff',
  anyMember,
  wrap(async (req, res) => {
    const list = await Staff.find({ business: req.business._id, archived: false }).sort({ sort: 1, createdAt: 1 }).populate('user', 'firstName lastName username phone');
    res.json({ staff: list.map(staffView) });
  })
);

b.post(
  '/staff',
  manager,
  wrap(async (req, res) => {
    const data = staffBody.parse(req.body);
    if ((await Staff.countDocuments({ business: req.business._id, archived: false })) >= 50) throw new HttpError(400, 'Xodimlar soni chegarasi: 50');
    const services = data.services.length ? await ownServices(req.business, data.services) : (await Service.find({ business: req.business._id, archived: false }).select('_id')).map((x) => x._id);
    const s = await Staff.create({ ...data, services, workingHours: data.workingHours ?? defaultHours(), business: req.business._id });
    res.status(201).json({ staff: staffView(s) });
  })
);

async function ownStaff(req) {
  const s = await Staff.findOne({ _id: objectId.parse(req.params.id), business: req.business._id, archived: false });
  if (!s) throw new HttpError(404, 'Xodim topilmadi');
  return s;
}

b.patch(
  '/staff/:id',
  manager,
  wrap(async (req, res) => {
    const s = await ownStaff(req);
    const data = parsePatch(staffBody, req.body);
    if (data.services) data.services = await ownServices(req.business, data.services);
    Object.assign(s, data);
    await s.save();
    res.json({ staff: staffView(s) });
  })
);

b.put(
  '/staff/:id/hours',
  manager,
  wrap(async (req, res) => {
    const s = await ownStaff(req);
    s.workingHours = hoursBody.parse(req.body.workingHours);
    await s.save();
    res.json({ staff: staffView(s) });
  })
);

b.put(
  '/staff/:id/time-off',
  manager,
  wrap(async (req, res) => {
    const s = await ownStaff(req);
    s.timeOff = timeOffBody.parse(req.body.timeOff);
    await s.save();
    res.json({ staff: staffView(s) });
  })
);

b.delete(
  '/staff/:id',
  manager,
  wrap(async (req, res) => {
    const s = await ownStaff(req);
    const future = await Booking.countDocuments({ staff: s._id, status: 'confirmed', startsAt: { $gt: new Date() } });
    if (future) throw new HttpError(409, `Bu xodimda ${future} ta kelgusi bron bor. Avval ularni boshqa ustaga ko'chiring yoki bekor qiling.`);
    s.archived = true;
    s.isActive = false;
    await s.save();
    res.json({ ok: true });
  })
);

/** Bir martalik taklif havolasi: xodim bosgach, Telegram akkaunti profilga bog'lanadi (7 kun amal qiladi) */
async function makeInvite({ business, role, staff, createdBy }) {
  const token = crypto.randomBytes(18).toString('base64url');
  await AuthCode.deleteMany({ kind: 'invite', business: business._id, role, ...(staff && { staff: staff._id }) });
  await AuthCode.create({ kind: 'invite', tokenHash: sha(token), business: business._id, role, staff: staff?._id, createdBy: createdBy._id, expiresAt: new Date(Date.now() + 7 * 86400e3) });
  return botLink(`inv_${token}`);
}

b.post(
  '/staff/:id/invite',
  manager,
  wrap(async (req, res) => {
    const s = await ownStaff(req);
    res.json({ link: await makeInvite({ business: req.business, role: 'staff', staff: s, createdBy: req.user }) });
  })
);

b.post(
  '/staff/:id/unlink',
  manager,
  wrap(async (req, res) => {
    const s = await ownStaff(req);
    const uid = s.user;
    s.user = undefined;
    await s.save();
    // Agar bu odam boshqa ustaga bog'lanmagan va faqat "staff" bo'lsa, a'zolik ham olinadi
    if (uid && !(await Staff.exists({ business: req.business._id, user: uid, archived: false }))) await Member.deleteOne({ business: req.business._id, user: uid, role: 'staff' });
    res.json({ staff: staffView(s) });
  })
);

/* ---------- a'zolar (adminlarni faqat ega boshqaradi) ---------- */
b.get(
  '/members',
  manager,
  wrap(async (req, res) => {
    const list = await Member.find({ business: req.business._id }).populate('user', 'firstName lastName username phone');
    res.json({
      members: list.map((m) => ({ id: m._id, role: m.role, me: String(m.user?._id) === String(req.user._id), name: m.user ? userName(m.user) || 'Foydalanuvchi' : '—', phone: m.user?.phone || '' })),
    });
  })
);

b.post(
  '/members/invite',
  owner,
  wrap(async (req, res) => {
    res.json({ link: await makeInvite({ business: req.business, role: 'admin', createdBy: req.user }) });
  })
);

b.delete(
  '/members/:id',
  owner,
  wrap(async (req, res) => {
    const m = await Member.findOne({ _id: objectId.parse(req.params.id), business: req.business._id });
    if (!m) throw new HttpError(404, "A'zo topilmadi");
    if (m.role === 'owner') throw new HttpError(400, "Egani o'chirib bo'lmaydi");
    // usta sifatida bog'langan bo'lsa, "staff" bo'lib qoladi
    if (await Staff.exists({ business: req.business._id, user: m.user, archived: false })) {
      m.role = 'staff';
      await m.save();
    } else await m.deleteOne();
    res.json({ ok: true });
  })
);

/* ---------- bronlar ---------- */
const populateAdmin = (q) => q.populate('staff', 'name').populate('client', 'name phone noShowCount onlineBlocked');

b.get(
  '/bookings',
  anyMember,
  wrap(async (req, res) => {
    const q = z
      .object({ from: dateStr.optional(), to: dateStr.optional(), staff: objectId.optional(), status: z.enum(STATUSES).optional(), q: z.string().trim().max(50).optional() })
      .parse(req.query);
    const from = q.from || todayStr();
    const to = q.to || from;
    if (to < from || to > addDays(from, 62)) throw new HttpError(400, "Sana oralig'i noto'g'ri (ko'pi bilan 2 oy)");
    const filter = { business: req.business._id, startsAt: { $gte: fromLocal(from, 0), $lt: fromLocal(addDays(to, 1), 0) } };
    if (q.status) filter.status = q.status;
    if (q.staff) filter.staff = q.staff;
    // Usta panelda faqat o'z kalendarini ko'radi
    if (req.role === 'staff') {
      const mine = (await Staff.find({ business: req.business._id, user: req.user._id }).select('_id')).map((s) => String(s._id));
      filter.staff = q.staff && mine.includes(q.staff) ? q.staff : { $in: mine };
    }
    if (q.q) {
      const rx = new RegExp(escapeRegex(q.q), 'i');
      const digits = q.q.replace(/\D/g, '');
      const or = [{ name: rx }];
      if (digits.length >= 3) or.push({ phone: new RegExp(escapeRegex(digits)) });
      const clients = await Client.find({ business: req.business._id, $or: or }).select('_id').limit(200);
      filter.client = { $in: clients.map((c) => c._id) };
    }
    const list = await populateAdmin(Booking.find(filter).sort({ startsAt: 1 }).limit(1000));
    res.json({ bookings: list.map(adminBookingView) });
  })
);

b.get(
  '/slots',
  manager,
  wrap(async (req, res) => {
    const q = z.object({ service: objectId, staff: z.union([z.literal('any'), objectId]).default('any'), date: dateStr, exclude: objectId.optional() }).parse(req.query);
    const service = await Service.findOne({ _id: q.service, business: req.business._id, archived: false });
    if (!service) throw new HttpError(404, 'Xizmat topilmadi');
    const { slots } = await findSlots({ business: req.business, service, staffIds: q.staff === 'any' ? [] : [q.staff], date: q.date, forAdmin: true, excludeBooking: q.exclude });
    res.json({ date: q.date, slots: slots.map((s) => ({ ...slotView(s), staff: s.staff })) });
  })
);

// Qo'lda bron: telefon orqali kelgan mijozni admin o'zi yozib qo'yadi
b.post(
  '/bookings',
  manager,
  wrap(async (req, res) => {
    const body = z
      .object({
        service: objectId,
        staff: z.union([z.literal('any'), objectId]),
        startsAt: z.string().datetime({ offset: true }),
        client: z.union([z.object({ id: objectId }), z.object({ phone: z.string().min(5).max(30), name: z.string().trim().max(60).default('') })]),
      })
      .parse(req.body);
    let client;
    if ('id' in body.client) {
      client = await Client.findOne({ _id: body.client.id, business: req.business._id });
      if (!client) throw new HttpError(404, 'Mijoz topilmadi');
    } else {
      const phone = normalizePhone(body.client.phone);
      if (!phone) throw new HttpError(400, "Telefon raqam noto'g'ri");
      client = await Client.findOne({ business: req.business._id, phone }).sort({ updatedAt: -1 });
      if (!client) client = await Client.create({ business: req.business._id, phone, name: body.client.name });
      else if (body.client.name && !client.name) {
        client.name = body.client.name;
        await client.save();
      }
    }
    const bk = await createBooking({ business: req.business, serviceId: body.service, staffId: body.staff, startsAt: body.startsAt, client, source: 'admin', actor: req.user });
    res.status(201).json({ booking: adminBookingView(await populateAdmin(Booking.findById(bk._id))) });
  })
);

b.patch(
  '/bookings/:id',
  manager,
  wrap(async (req, res) => {
    const body = z
      .object({
        action: z.enum(['cancel', 'reschedule', 'arrived', 'no_show', 'confirmed']),
        startsAt: z.string().datetime({ offset: true }).optional(),
        staff: objectId.optional(),
        reason: z.string().trim().max(200).default(''),
      })
      .parse(req.body);
    const bk = await Booking.findOne({ _id: objectId.parse(req.params.id), business: req.business._id });
    if (!bk) throw new HttpError(404, 'Bron topilmadi');
    let out;
    if (body.action === 'cancel') out = await cancelBooking({ booking: bk, business: req.business, by: 'business', actor: req.user, reason: body.reason });
    else if (body.action === 'reschedule') {
      if (!body.startsAt) throw new HttpError(400, 'Yangi vaqtni tanlang');
      if (body.staff && !(await Staff.exists({ _id: body.staff, business: req.business._id, archived: false }))) throw new HttpError(404, 'Xodim topilmadi');
      out = await rescheduleBooking({ booking: bk, business: req.business, startsAt: body.startsAt, staffId: body.staff, actor: req.user, byClient: false });
    } else out = await setAttendance({ booking: bk, status: body.action, actor: req.user });
    res.json({ booking: adminBookingView(await populateAdmin(Booking.findById(out._id))) });
  })
);

/* ---------- mijozlar ---------- */
const clientView = (c) => ({ id: c._id, name: c.name, phone: c.phone, note: c.note, visits: c.visits, noShowCount: c.noShowCount, onlineBlocked: c.onlineBlocked, telegram: !!c.user });

b.get(
  '/clients',
  manager,
  wrap(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 50);
    const filter = { business: req.business._id };
    if (q) {
      const digits = q.replace(/\D/g, '');
      filter.$or = [{ name: new RegExp(escapeRegex(q), 'i') }, ...(digits.length >= 3 ? [{ phone: new RegExp(escapeRegex(digits)) }] : [])];
    }
    const list = await Client.find(filter).sort({ updatedAt: -1 }).limit(50);
    res.json({ clients: list.map(clientView) });
  })
);

b.patch(
  '/clients/:id',
  manager,
  wrap(async (req, res) => {
    const c = await Client.findOne({ _id: objectId.parse(req.params.id), business: req.business._id });
    if (!c) throw new HttpError(404, 'Mijoz topilmadi');
    Object.assign(c, z.object({ name: z.string().trim().max(60), note: z.string().trim().max(500), onlineBlocked: z.boolean() }).partial().parse(req.body));
    await c.save();
    res.json({ client: clientView(c) });
  })
);

/* ---------- statistika ---------- */
b.get(
  '/stats',
  manager,
  wrap(async (req, res) => {
    const today = todayStr();
    const l = local(new Date());
    const monthStart = `${l.y}-${String(l.m).padStart(2, '0')}-01`;
    const nextMonth = l.m === 12 ? `${l.y + 1}-01-01` : `${l.y}-${String(l.m + 1).padStart(2, '0')}-01`;
    const base = { business: req.business._id };
    const month = { ...base, startsAt: { $gte: fromLocal(monthStart, 0), $lt: fromLocal(nextMonth, 0) } };
    const [todayCount, monthCount, clients, cancelled, noShow, online] = await Promise.all([
      Booking.countDocuments({ ...base, status: { $in: BLOCKING }, startsAt: { $gte: fromLocal(today, 0), $lt: fromLocal(addDays(today, 1), 0) } }),
      Booking.countDocuments({ ...month, status: { $in: BLOCKING } }),
      Booking.distinct('client', { ...month, status: { $in: BLOCKING } }),
      Booking.countDocuments({ ...month, status: { $in: ['cancelled_client', 'cancelled_business'] } }),
      Booking.countDocuments({ ...month, status: 'no_show' }),
      Booking.countDocuments({ ...month, status: { $in: BLOCKING }, source: 'bot' }),
    ]);
    res.json({ today: todayCount, month: monthCount, uniqueClients: clients.length, cancelled, noShow, online });
  })
);

/* ================= Super-admin: bizneslarni tasdiqlash/bloklash ================= */
export const superRouter = Router();
superRouter.use(requireSession, (req, _res, next) => next(isSuperAdmin(req.user) ? undefined : new HttpError(404, 'Topilmadi')));

superRouter.get(
  '/businesses',
  wrap(async (_req, res) => {
    const list = await Business.find({ status: { $ne: 'deleted' } }).sort({ createdAt: -1 }).limit(500).populate('owner', 'firstName lastName username phone').lean();
    const since = new Date(Date.now() - 30 * 86400e3);
    const counts = await Booking.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$business', n: { $sum: 1 } } }]);
    const byBiz = new Map(counts.map((c) => [String(c._id), c.n]));
    res.json({
      businesses: list.map((x) => ({
        id: x._id,
        name: x.name,
        slug: x.slug,
        category: x.category,
        status: x.status,
        phone: x.phone,
        createdAt: x.createdAt,
        owner: userName(x.owner),
        bookings30d: byBiz.get(String(x._id)) || 0,
      })),
    });
  })
);

// Deploydan keyin tekshirish: Render proksisi ortida mijoz IP to'g'ri aniqlanyaptimi (rate limit shunga tayanadi)
superRouter.get('/ip', (req, res) => {
  const h = (k) => req.get(k) || null;
  res.json({ ip: req.ip, ips: req.ips, xForwardedFor: h('x-forwarded-for'), trueClientIp: h('true-client-ip'), cfConnectingIp: h('cf-connecting-ip'), xRealIp: h('x-real-ip') });
});

superRouter.patch(
  '/businesses/:id',
  wrap(async (req, res) => {
    const { status } = z.object({ status: z.enum(['active', 'blocked']) }).parse(req.body);
    const x = await Business.findOneAndUpdate({ _id: objectId.parse(req.params.id), status: { $ne: 'deleted' } }, { status }, { returnDocument: 'after' });
    if (!x) throw new HttpError(404, 'Biznes topilmadi');
    res.json({ ok: true, status: x.status });
  })
);

export default r;
