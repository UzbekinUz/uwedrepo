import { Booking, Staff, BLOCKING } from './models/index.js';
import { addDays, dayOfWeek, daysBetween, fromLocal, todayStr, toMin } from './time.js';

// Qulf bo'lagi: bron egallagan har 15 daqiqa uchun slotlocks'da bitta yozuv
export const LOCK_MIN = 15;
const MS_MIN = 60e3;

/** Xizmat egallaydigan vaqt: davomiylik + bufer, 15 daqiqaga yuqoriga yaxlitlangan (qulflar bilan bir xil) */
export const occupiedMin = (svc) => Math.ceil((svc.durationMin + (svc.bufferMin || 0)) / LOCK_MIN) * LOCK_MIN;

/** [a,b) oraliqlaridan kesmalarni ayiradi */
function subtract(windows, cuts) {
  let out = windows;
  for (const [c0, c1] of cuts) {
    out = out.flatMap(([a, b]) => {
      if (c1 <= a || c0 >= b) return [[a, b]];
      const parts = [];
      if (c0 > a) parts.push([a, c0]);
      if (c1 < b) parts.push([c1, b]);
      return parts;
    });
  }
  return out;
}

/** Xodimning shu kundagi ish oraliqlari (kun boshidan daqiqalar): ish soatlari − tanaffuslar − dam olish kunlari */
export function workWindows(staff, dateStr) {
  if ((staff.timeOff || []).some((t) => t.from <= dateStr && dateStr <= t.to)) return [];
  const dow = dayOfWeek(dateStr);
  const rows = (staff.workingHours || []).filter((h) => h.day === dow);
  const windows = rows.map((h) => [toMin(h.from), toMin(h.to)]).filter(([a, b]) => b > a);
  const breaks = rows.flatMap((h) => h.breaks || []).map((b) => [toMin(b.from), toMin(b.to)]);
  return subtract(windows, breaks).sort((x, y) => x[0] - y[0]);
}

/**
 * Bitta xodim uchun bo'sh boshlanish vaqtlari (ms). Sof funksiya: bazaga murojaat qilmaydi.
 * busy — mavjud bronlar [startMs, blockedUntilMs] ro'yxati.
 */
export function staffSlotStarts({ staff, dateStr, occupied, step, busy, notBefore }) {
  const out = [];
  for (const [a, b] of workWindows(staff, dateStr)) {
    for (let t = a; t + occupied <= b; t += step) {
      const s = fromLocal(dateStr, t).getTime();
      const e = s + occupied * MS_MIN;
      if (s < notBefore) continue;
      if (busy.some(([bs, be]) => bs < e && s < be)) continue;
      out.push(s);
    }
  }
  return out;
}

/** Mijoz bron qila oladigan sanalar oralig'i: bugundan boshlab maxDaysAhead kun */
export function bookableDates(business, now = new Date()) {
  const today = todayStr(now);
  return { first: today, last: addDays(today, business.settings.maxDaysAhead - 1) };
}

/**
 * Bir necha kun uchun bo'sh slotlar. Natija: { 'YYYY-MM-DD': [{ start: Date, staff: [id, ...] }] }
 * staffIds bo'sh bo'lsa — shu xizmatni bajaradigan barcha faol xodimlar ("Farqi yo'q").
 * forAdmin: admin qo'lda bron qiladi — minimal oldindan vaqt va oldinga kunlar chegarasi qo'llanmaydi.
 */
export async function findSlotsRange({ business, service, staffIds = [], fromDate, days = 1, now = new Date(), forAdmin = false, excludeBooking }) {
  const result = {};
  let dates = Array.from({ length: days }, (_, i) => addDays(fromDate, i));
  if (!forAdmin) {
    const { first, last } = bookableDates(business, now);
    dates = dates.filter((d) => d >= first && d <= last);
  } else {
    dates = dates.filter((d) => daysBetween(todayStr(now), d) >= 0 && daysBetween(todayStr(now), d) <= 90);
  }
  if (!dates.length) return { slots: result, staff: [], loads: {} };

  const filter = { business: business._id, isActive: true, archived: false, services: service._id };
  if (staffIds.length) filter._id = { $in: staffIds };
  const staffList = await Staff.find(filter).sort({ sort: 1, createdAt: 1 }).lean();
  if (!staffList.length) return { slots: result, staff: [], loads: {} };

  const rangeStart = fromLocal(dates[0], 0);
  const rangeEnd = fromLocal(addDays(dates[dates.length - 1], 1), 0);
  const bq = { staff: { $in: staffList.map((s) => s._id) }, status: { $in: BLOCKING }, startsAt: { $lt: rangeEnd }, blockedUntil: { $gt: rangeStart } };
  if (excludeBooking) bq._id = { $ne: excludeBooking };
  const bookings = await Booking.find(bq).select('staff startsAt blockedUntil').lean();

  const busyBy = new Map(staffList.map((s) => [String(s._id), []]));
  for (const b of bookings) busyBy.get(String(b.staff))?.push([b.startsAt.getTime(), b.blockedUntil.getTime()]);

  const occupied = occupiedMin(service);
  const step = business.settings.slotStepMin || 15;
  const notBefore = forAdmin ? now.getTime() - 60 * MS_MIN : now.getTime() + business.settings.minLeadMin * MS_MIN;
  const loads = {}; // kun -> xodim -> band daqiqalar ("Farqi yo'q" uchun eng kam band xodimni tanlash)

  for (const d of dates) {
    const dayStart = fromLocal(d, 0).getTime();
    const dayEnd = dayStart + 24 * 60 * MS_MIN;
    const map = new Map();
    loads[d] = {};
    for (const s of staffList) {
      const busy = busyBy.get(String(s._id));
      loads[d][String(s._id)] = busy.filter(([a]) => a >= dayStart && a < dayEnd).reduce((sum, [a, b]) => sum + (b - a) / MS_MIN, 0);
      for (const t of staffSlotStarts({ staff: s, dateStr: d, occupied, step, busy, notBefore })) {
        if (!map.has(t)) map.set(t, []);
        map.get(t).push(String(s._id));
      }
    }
    result[d] = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([t, ids]) => ({ start: new Date(t), staff: ids }));
  }
  return { slots: result, staff: staffList, loads };
}

export async function findSlots(args) {
  const { slots, staff, loads } = await findSlotsRange({ ...args, fromDate: args.date, days: 1 });
  return { slots: slots[args.date] || [], staff, loads: loads[args.date] || {} };
}

/** Band bo'lgan vaqt o'rniga: so'ralgan vaqtga eng yaqin 3 ta bo'sh slot (shu kun va keyingi 2 kun) */
export async function nearestSlots({ business, service, staffIds, around, now = new Date(), forAdmin = false, excludeBooking }) {
  const date = todayStr(around) < todayStr(now) ? todayStr(now) : todayStr(around);
  const { slots } = await findSlotsRange({ business, service, staffIds, fromDate: date, days: 3, now, forAdmin, excludeBooking });
  const t = new Date(around).getTime();
  return Object.values(slots)
    .flat()
    .sort((a, b) => Math.abs(a.start - t) - Math.abs(b.start - t))
    .slice(0, 3)
    .sort((a, b) => a.start - b.start);
}

/** Bron egallaydigan 15 daqiqalik bo'laklar boshlanishi */
export function lockChunks(startsAt, blockedUntil) {
  const out = [];
  for (let t = new Date(startsAt).getTime(); t < new Date(blockedUntil).getTime(); t += LOCK_MIN * MS_MIN) out.push(new Date(t));
  return out;
}
