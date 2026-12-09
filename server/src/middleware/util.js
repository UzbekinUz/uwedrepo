import { ZodError } from 'zod';

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: "Noto'g'ri identifikator" });
  if (err.name === 'ValidationError') return res.status(400).json({ error: Object.values(err.errors).map((e) => e.message).join('; ') });
  if (err.code === 11000) return res.status(409).json({ error: "Bu ma'lumot allaqachon mavjud" });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: "So'rov tanasi noto'g'ri JSON" });
  if (err.status) return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
  console.error(err);
  res.status(500).json({ error: 'Serverda xatolik' });
}

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Telefon: +998XXXXXXXXX ko'rinishiga keltiradi; noto'g'ri bo'lsa null */
export function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 9) d = `998${d}`;
  if (!/^\d{11,15}$/.test(d)) return null;
  return `+${d}`;
}

/** Loglar uchun: +99890*****67 */
export const maskPhone = (p) => (p ? String(p).replace(/^(\+?\d{5})\d+(\d{2})$/, '$1*****$2') : p);
