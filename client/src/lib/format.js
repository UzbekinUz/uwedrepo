// Ekranda hamma vaqt Asia/Tashkent bo'yicha (UTC+5)
const TZ = 'Asia/Tashkent';
const OFFSET = 5 * 3600e3;
const pad = (n) => String(n).padStart(2, '0');

const local = (d) => new Date(new Date(d).getTime() + OFFSET);
export const dateKey = (d = new Date()) => local(d).toISOString().slice(0, 10);
export const addDays = (key, n) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
export const timeOf = (d) => {
  const x = local(d);
  return `${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}`;
};
export const minutesOf = (d) => {
  const x = local(d);
  return x.getUTCHours() * 60 + x.getUTCMinutes();
};
/** Toshkent sanasi + "HH:MM" → ISO (UTC) */
export const toIso = (key, hhmm) => new Date(Date.parse(`${key}T${hhmm}:00Z`) - OFFSET).toISOString();

const MONTHS = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
};
const DOW = {
  uz: ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha'],
  ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
};
const DOW_LONG = {
  uz: ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'],
  ru: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'],
};
const L = (lang) => (lang === 'ru' ? 'ru' : 'uz');

export const dayParts = (key, lang = 'uz') => {
  const d = new Date(`${key}T00:00:00Z`);
  return { dow: DOW[L(lang)][d.getUTCDay()], day: d.getUTCDate(), month: MONTHS[L(lang)][d.getUTCMonth()] };
};
/** "12-dekabr, payshanba" / "12 декабря, четверг" */
export function dayLabel(key, lang = 'uz') {
  const d = new Date(`${key}T00:00:00Z`);
  const m = MONTHS[L(lang)][d.getUTCMonth()];
  const day = L(lang) === 'ru' ? `${d.getUTCDate()} ${m}` : `${d.getUTCDate()}-${m}`;
  return `${day}, ${DOW_LONG[L(lang)][d.getUTCDay()]}`;
}
export const dateTimeLabel = (iso, lang = 'uz') => `${dayLabel(dateKey(iso), lang)}, ${timeOf(iso)}`;

export const money = (n, lang = 'uz') => `${Number(n || 0).toLocaleString('ru-RU').replace(/ |,/g, ' ')} ${L(lang) === 'ru' ? 'сум' : "so'm"}`;
export const duration = (min, lang = 'uz') => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (L(lang) === 'ru') return [h && `${h} ч`, m && `${m} мин`].filter(Boolean).join(' ');
  return [h && `${h} soat`, m && `${m} daq`].filter(Boolean).join(' ');
};
export { TZ };
