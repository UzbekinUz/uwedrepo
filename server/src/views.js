// API javoblari uchun ko'rinishlar (faqat kerakli maydonlar) va umumiy validatsiya
import { z } from 'zod';
import { Business } from './models/index.js';
import { clientCanChange } from './bookings.js';
import { fmtTime } from './time.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Noto'g'ri identifikator");

export const publicBusiness = (b) => ({
  id: b._id,
  slug: b.slug,
  name: b.name,
  category: b.category,
  address: b.address,
  landmark: b.landmark,
  location: b.location?.lat != null ? b.location : null,
  phone: b.phone,
  logoUrl: b.logoUrl,
  settings: { maxDaysAhead: b.settings.maxDaysAhead, cancelHours: b.settings.cancelHours, slotStepMin: b.settings.slotStepMin, minLeadMin: b.settings.minLeadMin },
});

export const publicService = (s) => ({ id: s._id, nameUz: s.nameUz, nameRu: s.nameRu || s.nameUz, category: s.category, durationMin: s.durationMin, price: s.price });
export const publicStaff = (s) => ({ id: s._id, name: s.name, photoUrl: s.photoUrl, services: (s.services || []).map(String) });

export const slotView = (s) => ({ start: s.start, time: fmtTime(s.start) });

/** Mijozga ko'rsatiladigan bron (Mini App "Mening bronlarim") */
export function clientBookingView(b, now = new Date()) {
  const biz = b.business;
  return {
    id: b._id,
    status: b.status,
    startsAt: b.startsAt,
    endsAt: b.endsAt,
    price: b.price,
    serviceName: b.serviceName,
    service: String(b.service?._id || b.service),
    staff: b.staff ? { id: b.staff._id, name: b.staff.name } : null,
    business: biz ? { slug: biz.slug, name: biz.name, address: biz.address, landmark: biz.landmark, phone: biz.phone, location: biz.location?.lat != null ? biz.location : null } : null,
    canChange: biz?.settings ? clientCanChange(b, biz, now) : false,
    cancelHours: biz?.settings?.cancelHours,
  };
}

/** Admin panel uchun bron */
export function adminBookingView(b) {
  return {
    id: b._id,
    status: b.status,
    source: b.source,
    startsAt: b.startsAt,
    endsAt: b.endsAt,
    blockedUntil: b.blockedUntil,
    durationMin: b.durationMin,
    price: b.price,
    serviceName: b.serviceName,
    service: String(b.service?._id || b.service),
    staff: b.staff ? { id: b.staff._id || b.staff, name: b.staff.name } : null,
    client: b.client ? { id: b.client._id, name: b.client.name, phone: b.client.phone, noShowCount: b.client.noShowCount, onlineBlocked: b.client.onlineBlocked } : null,
    cancelReason: b.cancelReason,
    clientConfirmed: !!b.clientConfirmedAt,
    createdAt: b.createdAt,
  };
}

/* ---------- slug: havoladagi biznes nomi (t.me/Bot?start=<slug>) ---------- */
const RESERVED = new Set(['app', 'api', 'panel', 'admin', 'login', 'start', 'help', 'privacy', 'navbatuz', 'support']);
export const slugRegex = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };

export const isValidSlug = (s) => slugRegex.test(s) && !RESERVED.has(s) && !s.includes('--');

export function slugify(name) {
  const base = String(name)
    .toLowerCase()
    .split('')
    .map((c) => CYR[c] ?? c)
    .join('')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/, '');
  return base.length >= 3 ? base : `biz-${base || Math.random().toString(36).slice(2, 6)}`;
}

export async function uniqueSlug(name) {
  const base = slugify(name);
  for (let i = 0; i < 20; i++) {
    const s = i === 0 ? base : `${base}-${i < 10 ? i + 1 : Math.random().toString(36).slice(2, 6)}`;
    if (isValidSlug(s) && !(await Business.exists({ slug: s }))) return s;
  }
  return `biz-${Date.now().toString(36)}`;
}

/** Foydalanuvchini ko'rsatish: ism → @username → telefon */
export const userName = (u) => (u ? [u.firstName, u.lastName].filter(Boolean).join(' ') || (u.username ? `@${u.username}` : '') || u.phone || '' : '');
