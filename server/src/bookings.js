import mongoose from 'mongoose';
import { Booking, Client, Service, SlotLock, Staff } from './models/index.js';
import { findSlots, lockChunks, nearestSlots, occupiedMin, LOCK_MIN } from './slots.js';
import { addMin, local } from './time.js';
import { HttpError } from './middleware/util.js';
import { onBookingEvent, scheduleReminders, cancelReminders } from './notify.js';

const MS_MIN = 60e3;

/** Dublikat kalit xatosi (slotlocks unique indeksi) */
const isDup = (e) => e?.code === 11000 || e?.writeErrors?.some?.((w) => (w.code ?? w.err?.code) === 11000) || /E11000/.test(e?.message || '');

/** Tranzaksiya: withTransaction vaqtinchalik xatolarda (WriteConflict) o'zi qayta urinadi */
export async function withTxn(fn) {
  const session = await mongoose.startSession();
  try {
    let out;
    await session.withTransaction(async () => {
      out = await fn(session);
    });
    return out;
  } finally {
    await session.endSession();
  }
}

const slotView = (s) => ({ start: s.start, staff: s.staff });

async function conflict(args) {
  const alternatives = await nearestSlots(args).catch(() => []);
  return new HttpError(409, "Bu vaqt hozirgina band bo'ldi", { code: 'slot_taken', alternatives: alternatives.map(slotView) });
}

const aligned = (d) => d.getTime() % (LOCK_MIN * MS_MIN) === 0;

/** Mijoz yozuvi: bitta odam har biznesda alohida */
export async function clientForUser(business, user) {
  // Ism faqat birinchi marta yoziladi (admin keyin tahrirlagan bo'lsa, ustidan yozilmaydi); telefon har safar yangilanadi
  const update = { $setOnInsert: { name: user.name || '' } };
  if (user.phone) update.$set = { phone: user.phone };
  return Client.findOneAndUpdate({ business: business._id, user: user._id }, update, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
}

/** Mijoz o'zi bekor qila/ko'chira oladimi (biznes belgilagan muddatgacha) */
export function clientCanChange(booking, business, now = new Date()) {
  if (booking.status !== 'confirmed') return false;
  return booking.startsAt.getTime() - now.getTime() >= business.settings.cancelHours * 3600e3;
}

async function loadService(business, serviceId, { forAdmin }) {
  const q = { _id: serviceId, business: business._id, archived: false };
  if (!forAdmin) q.isActive = true;
  const service = await Service.findOne(q);
  if (!service) throw new HttpError(404, 'Xizmat topilmadi');
  return service;
}

/** Bron uchun nomzod xodimlar: mijozda — hisoblangan bo'sh slotlardan; adminda — tanlangan xodim (ish soatidan tashqari ham mumkin) */
async function candidates({ business, service, staffId, startsAt, now, forAdmin, excludeBooking }) {
  if (!aligned(startsAt)) throw new HttpError(400, "Vaqt 15 daqiqalik qadamda bo'lishi kerak");
  if (forAdmin && staffId && staffId !== 'any') {
    const st = await Staff.findOne({ _id: staffId, business: business._id, archived: false, isActive: true });
    if (!st) throw new HttpError(404, 'Xodim topilmadi');
    if (startsAt.getTime() < now.getTime() - 60 * MS_MIN) throw new HttpError(400, "O'tib ketgan vaqtga bron qilib bo'lmaydi");
    return [String(st._id)];
  }
  const staffIds = staffId && staffId !== 'any' ? [staffId] : [];
  const date = local(startsAt).date;
  const { slots, loads } = await findSlots({ business, service, staffIds, date, now, forAdmin, excludeBooking });
  const hit = slots.find((s) => s.start.getTime() === startsAt.getTime());
  if (!hit) return [];
  // "Farqi yo'q": shu kuni eng kam band xodim birinchi
  return [...hit.staff].sort((a, b) => (loads[a] ?? 0) - (loads[b] ?? 0));
}

/**
 * Bron yaratish. Ikki mijoz bir slotni bir vaqtda bossa, birinchisi yutadi: buni slotlocks (staff, slotStart)
 * unique indeksi kafolatlaydi; ikkinchisi 409 va eng yaqin 3 ta bo'sh slotni oladi.
 */
export async function createBooking({ business, serviceId, staffId, startsAt, user, client, source = 'bot', actor, now = new Date() }) {
  const forAdmin = source === 'admin';
  const service = await loadService(business, serviceId, { forAdmin });
  startsAt = new Date(startsAt);
  if (Number.isNaN(startsAt.getTime())) throw new HttpError(400, "Vaqt noto'g'ri");

  if (!client) client = await clientForUser(business, user);
  if (!forAdmin && client.onlineBlocked) throw new HttpError(403, "Bu biznesga onlayn yozilish siz uchun cheklangan. Iltimos, qo'ng'iroq qiling.", { code: 'blocked', phone: business.phone });

  const staffIds = staffId && staffId !== 'any' ? [staffId] : [];
  const list = await candidates({ business, service, staffId, startsAt, now, forAdmin });
  const occupied = occupiedMin(service);
  const blockedUntil = addMin(startsAt, occupied);

  for (const sid of list) {
    try {
      const booking = await withTxn(async (session) => {
        const [b] = await Booking.create(
          [
            {
              business: business._id,
              client: client._id,
              user: client.user || user?._id,
              staff: sid,
              service: service._id,
              serviceName: { uz: service.nameUz, ru: service.nameRu || service.nameUz },
              startsAt,
              endsAt: addMin(startsAt, service.durationMin),
              blockedUntil,
              durationMin: service.durationMin,
              price: service.price,
              source,
              createdBy: actor?._id,
              history: [{ action: 'created', by: actor?._id }],
            },
          ],
          { session }
        );
        await SlotLock.insertMany(lockChunks(startsAt, blockedUntil).map((t) => ({ staff: sid, slotStart: t, booking: b._id })), { session });
        return b;
      });
      await scheduleReminders(booking, business);
      await onBookingEvent(booking, 'created', actor);
      return booking;
    } catch (e) {
      if (!isDup(e)) throw e;
      // bu xodimning shu vaqti hozirgina band bo'ldi — "Farqi yo'q" bo'lsa keyingi xodimni sinaymiz
    }
  }
  throw await conflict({ business, service, staffIds, around: startsAt, now, forAdmin });
}

/** Bekor qilish: holat o'zgaradi va qulflar bitta tranzaksiyada o'chiriladi — slot darhol bo'shaydi */
export async function cancelBooking({ booking, business, by, actor, reason = '', late = false }) {
  const status = by === 'client' ? 'cancelled_client' : 'cancelled_business';
  const updated = await withTxn(async (session) => {
    const b = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'confirmed' },
      { $set: { status, cancelReason: reason, cancelledAt: new Date() }, $push: { history: { action: status, by: actor?._id, note: late ? 'late' : reason || undefined } } },
      { returnDocument: 'after', session }
    );
    if (!b) throw new HttpError(409, "Bron allaqachon bekor qilingan yoki yakunlangan");
    await SlotLock.deleteMany({ booking: b._id }, { session });
    return b;
  });
  await cancelReminders(updated._id);
  await onBookingEvent(updated, by === 'client' ? 'cancelled_client' : 'cancelled_business', actor, { business });
  return updated;
}

/** Ko'chirish: eski slotni bo'shatish + yangisini band qilish, bitta tranzaksiyada */
export async function rescheduleBooking({ booking, business, startsAt, staffId, actor, byClient, now = new Date() }) {
  if (booking.status !== 'confirmed') throw new HttpError(409, "Faqat tasdiqlangan bronni ko'chirish mumkin");
  const forAdmin = !byClient;
  const service = await Service.findOne({ _id: booking.service, business: business._id });
  if (!service) throw new HttpError(404, 'Xizmat topilmadi');
  startsAt = new Date(startsAt);
  if (Number.isNaN(startsAt.getTime())) throw new HttpError(400, "Vaqt noto'g'ri");
  // Mijoz o'sha usta bilan ko'chiradi; admin boshqa ustaga ham o'tkaza oladi
  const targetStaff = byClient ? String(booking.staff) : String(staffId || booking.staff);
  const list = await candidates({ business, service, staffId: targetStaff, startsAt, now, forAdmin, excludeBooking: booking._id });
  if (!list.length) throw await conflict({ business, service, staffIds: [targetStaff], around: startsAt, now, forAdmin, excludeBooking: booking._id });

  // Bron vaqtida saqlangan davomiylik va bufer bilan (xizmat keyin o'zgargan bo'lsa ham)
  const occupied = Math.round((booking.blockedUntil - booking.startsAt) / MS_MIN);
  const blockedUntil = addMin(startsAt, occupied);
  const from = booking.startsAt;
  const fromStaff = booking.staff;
  let updated;
  try {
    updated = await withTxn(async (session) => {
      await SlotLock.deleteMany({ booking: booking._id }, { session });
      await SlotLock.insertMany(lockChunks(startsAt, blockedUntil).map((t) => ({ staff: targetStaff, slotStart: t, booking: booking._id })), { session });
      const b = await Booking.findOneAndUpdate(
        { _id: booking._id, status: 'confirmed' },
        {
          $set: { startsAt, endsAt: addMin(startsAt, booking.durationMin || service.durationMin), blockedUntil, staff: targetStaff, clientConfirmedAt: null },
          $push: { history: { action: 'rescheduled', by: actor?._id, from, to: startsAt } },
        },
        { returnDocument: 'after', session }
      );
      if (!b) throw new HttpError(409, "Bron holati o'zgargan, sahifani yangilang");
      return b;
    });
  } catch (e) {
    if (!isDup(e)) throw e;
    throw await conflict({ business, service, staffIds: [targetStaff], around: startsAt, now, forAdmin, excludeBooking: booking._id });
  }
  await scheduleReminders(updated, business);
  await onBookingEvent(updated, byClient ? 'rescheduled_client' : 'rescheduled_business', actor, { business, from, fromStaff });
  return updated;
}

/** "Keldi" / "Kelmadi" belgisi (yoki xatoni tuzatish uchun "Tasdiqlangan"ga qaytarish). Slot band qolaveradi. */
export async function setAttendance({ booking, status, actor, now = new Date() }) {
  if (!['arrived', 'no_show', 'confirmed'].includes(status)) throw new HttpError(400, "Noto'g'ri holat");
  if (!['confirmed', 'arrived', 'no_show'].includes(booking.status)) throw new HttpError(409, 'Bekor qilingan bronni belgilab bo\'lmaydi');
  if (status !== 'confirmed' && booking.startsAt.getTime() - now.getTime() > 60 * MS_MIN) throw new HttpError(400, 'Bron vaqti hali kelmagan');
  const prev = booking.status;
  if (prev === status) return booking;
  const b = await Booking.findOneAndUpdate(
    { _id: booking._id, status: prev },
    { $set: { status }, $push: { history: { action: status, by: actor?._id } } },
    { returnDocument: 'after' }
  );
  if (!b) throw new HttpError(409, "Bron holati o'zgargan, sahifani yangilang");
  const inc = { noShowCount: (status === 'no_show') - (prev === 'no_show'), visits: (status === 'arrived') - (prev === 'arrived') };
  await Client.updateOne({ _id: b.client }, { $inc: inc });
  if (status !== 'confirmed') await cancelReminders(b._id);
  return b;
}
