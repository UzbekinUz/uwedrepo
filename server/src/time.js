// Barcha vaqtlar bazada UTC'da, ekranda Asia/Tashkent (UTC+5, yozgi vaqt yo'q) bo'yicha.
export const TZ_OFFSET_MIN = 5 * 60;
const MS_MIN = 60e3;
const MS_DAY = 24 * 60 * MS_MIN;

const pad = (n) => String(n).padStart(2, '0');

/** UTC sanani Toshkent vaqtidagi qismlarga ajratadi */
export function local(date) {
  const x = new Date(new Date(date).getTime() + TZ_OFFSET_MIN * MS_MIN);
  const y = x.getUTCFullYear();
  const m = x.getUTCMonth() + 1;
  const d = x.getUTCDate();
  const dow = x.getUTCDay() || 7; // 1 = dushanba ... 7 = yakshanba
  return { y, m, d, dow, minutes: x.getUTCHours() * 60 + x.getUTCMinutes(), date: `${y}-${pad(m)}-${pad(d)}` };
}

export const isDateStr = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Toshkent sanasi (YYYY-MM-DD) + kun boshidan daqiqalar -> UTC Date */
export function fromLocal(dateStr, minutes = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + (minutes - TZ_OFFSET_MIN) * MS_MIN);
}

export const todayStr = (now = new Date()) => local(now).date;
export function addDays(dateStr, n) {
  const t = Date.parse(`${dateStr}T00:00:00Z`) + n * MS_DAY;
  return new Date(t).toISOString().slice(0, 10);
}
export const dayOfWeek = (dateStr) => new Date(`${dateStr}T00:00:00Z`).getUTCDay() || 7;
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_DAY);

/** "09:30" -> 570 */
export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const fmtMin = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const addMin = (date, min) => new Date(new Date(date).getTime() + min * MS_MIN);

const MONTHS = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
};
const DOWS = {
  uz: ['dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba', 'yakshanba'],
  ru: ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'],
};

/** Xabarlar uchun: "12-dekabr, payshanba, 14:30" / "12 декабря, четверг, 14:30" */
export function fmtDateTime(date, lang = 'uz') {
  const l = local(date);
  const L = lang === 'ru' ? 'ru' : 'uz';
  const day = L === 'ru' ? `${l.d} ${MONTHS.ru[l.m - 1]}` : `${l.d}-${MONTHS.uz[l.m - 1]}`;
  return `${day}, ${DOWS[L][l.dow - 1]}, ${fmtMin(l.minutes)}`;
}
export const fmtTime = (date) => fmtMin(local(date).minutes);
