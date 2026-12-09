import { Router } from 'express';
import { z } from 'zod';
import { Booking, Business, Service, Staff } from '../models/index.js';
import { bookableDates, findSlots, findSlotsRange } from '../slots.js';
import { daysBetween, isDateStr } from '../time.js';
import { HttpError, wrap } from '../middleware/util.js';
import { requireTgUser } from '../middleware/auth.js';
import { cancelBooking, clientCanChange, createBooking, rescheduleBooking } from '../bookings.js';
import { clientBookingView, objectId, publicBusiness, publicService, publicStaff, slotView } from '../views.js';

/* ================= Ochiq: biznes sahifasi va bo'sh slotlar (Mini App) ================= */
export const pub = Router();

async function activeBusiness(slug) {
  const b = await Business.findOne({ slug: String(slug).toLowerCase(), status: 'active' });
  if (!b) throw new HttpError(404, 'Biznes topilmadi');
  return b;
}

pub.get(
  '/b/:slug',
  wrap(async (req, res) => {
    const b = await activeBusiness(req.params.slug);
    const [services, staff] = await Promise.all([
      Service.find({ business: b._id, isActive: true, archived: false }).sort({ sort: 1, createdAt: 1 }).lean(),
      Staff.find({ business: b._id, isActive: true, archived: false, 'workingHours.0': { $exists: true } }).sort({ sort: 1, createdAt: 1 }).lean(),
    ]);
    const serviceIds = new Set(services.map((s) => String(s._id)));
    res.json({
      business: publicBusiness(b),
      services: services.map(publicService),
      staff: staff.map(publicStaff).map((s) => ({ ...s, services: s.services.filter((id) => serviceIds.has(id)) })).filter((s) => s.services.length),
    });
  })
);

const slotQuery = z.object({ service: objectId, staff: z.union([z.literal('any'), objectId]).default('any') });

async function loadForSlots(req) {
  const b = await activeBusiness(req.params.slug);
  const q = slotQuery.parse(req.query);
  const service = await Service.findOne({ _id: q.service, business: b._id, isActive: true, archived: false });
  if (!service) throw new HttpError(404, 'Xizmat topilmadi');
  return { b, service, staffIds: q.staff === 'any' ? [] : [q.staff] };
}

// 14 kunlik kalendar: har kunda nechta bo'sh slot bor (to'la kunlar kulrang ko'rsatiladi)
pub.get(
  '/b/:slug/availability',
  wrap(async (req, res) => {
    const { b, service, staffIds } = await loadForSlots(req);
    const { first, last } = bookableDates(b);
    const { slots } = await findSlotsRange({ business: b, service, staffIds, fromDate: first, days: daysBetween(first, last) + 1 });
    res.json({ days: Object.entries(slots).map(([date, list]) => ({ date, count: list.length })) });
  })
);

pub.get(
  '/b/:slug/slots',
  wrap(async (req, res) => {
    const { b, service, staffIds } = await loadForSlots(req);
    const date = String(req.query.date || '');
    if (!isDateStr(date)) throw new HttpError(400, "Sana noto'g'ri");
    const { slots } = await findSlots({ business: b, service, staffIds, date });
    res.json({ date, slots: slots.map(slotView) });
  })
);

/* ================= Mini App: mijoz (Telegram initData bilan) ================= */
export const app = Router();
app.use(requireTgUser);

const meView = (u) => ({ id: u._id, name: u.name, phone: u.phone || '', lang: u.lang || 'uz', consent: !!u.consentAt });

app.get('/me', (req, res) => res.json(meView(req.user)));

app.patch(
  '/me',
  wrap(async (req, res) => {
    const { lang } = z.object({ lang: z.enum(['uz', 'ru']) }).parse(req.body);
    req.user.lang = lang;
    await req.user.save();
    res.json(meView(req.user));
  })
);

app.post(
  '/consent',
  wrap(async (req, res) => {
    if (!req.user.consentAt) {
      req.user.consentAt = new Date();
      await req.user.save();
    }
    res.json(meView(req.user));
  })
);

const populateForClient = (q) => q.populate('business', 'slug name address landmark phone location settings').populate('staff', 'name');

app.post(
  '/bookings',
  wrap(async (req, res) => {
    const body = z.object({ slug: z.string().min(3).max(40), service: objectId, staff: z.union([z.literal('any'), objectId]), startsAt: z.string().datetime({ offset: true }) }).parse(req.body);
    if (!req.user.consentAt) throw new HttpError(428, 'Avval shaxsiy ma\'lumotlar siyosatiga rozilik bering', { code: 'need_consent' });
    if (!req.user.phone) throw new HttpError(428, 'Telefon raqamingizni ulashing', { code: 'need_phone' });
    const business = await activeBusiness(body.slug);
    const b = await createBooking({ business, serviceId: body.service, staffId: body.staff, startsAt: body.startsAt, user: req.user, source: 'bot', actor: req.user });
    res.status(201).json({ booking: clientBookingView(await populateForClient(Booking.findById(b._id))) });
  })
);

app.get(
  '/bookings',
  wrap(async (req, res) => {
    const now = new Date();
    const [upcoming, past] = await Promise.all([
      populateForClient(Booking.find({ user: req.user._id, status: 'confirmed', endsAt: { $gte: now } }).sort({ startsAt: 1 }).limit(50)),
      populateForClient(Booking.find({ user: req.user._id, $or: [{ status: { $ne: 'confirmed' } }, { endsAt: { $lt: now } }] }).sort({ startsAt: -1 }).limit(30)),
    ]);
    res.json({ upcoming: upcoming.map((b) => clientBookingView(b, now)), past: past.map((b) => clientBookingView(b, now)) });
  })
);

/** Mijozning o'z broni (boshqa odamning bronini ID bilan ham ocholmaydi) */
async function ownBooking(req) {
  const b = await Booking.findOne({ _id: objectId.parse(req.params.id), user: req.user._id });
  if (!b) throw new HttpError(404, 'Bron topilmadi');
  const business = await Business.findById(b.business);
  if (!business || business.status !== 'active') throw new HttpError(404, 'Biznes topilmadi');
  if (!clientCanChange(b, business)) {
    throw new HttpError(409, b.status === 'confirmed' ? "Bekor qilish muddati o'tgan. Iltimos, biznesga qo'ng'iroq qiling." : 'Bu bron endi faol emas', { code: 'too_late', phone: business.phone });
  }
  return { b, business };
}

app.post(
  '/bookings/:id/cancel',
  wrap(async (req, res) => {
    const { b, business } = await ownBooking(req);
    const updated = await cancelBooking({ booking: b, business, by: 'client', actor: req.user });
    res.json({ booking: clientBookingView(await populateForClient(Booking.findById(updated._id))) });
  })
);

// Ko'chirish uchun kalendar: o'sha xizmat va usta, mijozning o'z broni band deb hisoblanmaydi
async function rescheduleContext(req) {
  const { b, business } = await ownBooking(req);
  const service = await Service.findOne({ _id: b.service, business: business._id });
  if (!service) throw new HttpError(404, 'Xizmat topilmadi');
  return { b, business, service };
}

app.get(
  '/bookings/:id/availability',
  wrap(async (req, res) => {
    const { b, business, service } = await rescheduleContext(req);
    const { first, last } = bookableDates(business);
    const { slots } = await findSlotsRange({ business, service, staffIds: [String(b.staff)], fromDate: first, days: daysBetween(first, last) + 1, excludeBooking: b._id });
    res.json({ days: Object.entries(slots).map(([date, list]) => ({ date, count: list.length })) });
  })
);

app.get(
  '/bookings/:id/slots',
  wrap(async (req, res) => {
    const { b, business, service } = await rescheduleContext(req);
    const date = String(req.query.date || '');
    if (!isDateStr(date)) throw new HttpError(400, "Sana noto'g'ri");
    const { slots } = await findSlots({ business, service, staffIds: [String(b.staff)], date, excludeBooking: b._id });
    res.json({ date, slots: slots.map(slotView) });
  })
);

app.post(
  '/bookings/:id/reschedule',
  wrap(async (req, res) => {
    const { startsAt } = z.object({ startsAt: z.string().datetime({ offset: true }) }).parse(req.body);
    const { b, business } = await ownBooking(req);
    const updated = await rescheduleBooking({ booking: b, business, startsAt, actor: req.user, byClient: true });
    res.json({ booking: clientBookingView(await populateForClient(Booking.findById(updated._id))) });
  })
);
