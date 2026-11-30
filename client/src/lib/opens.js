const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** "7-dekabr, 14:00" — Toshkent vaqtida */
export function fmtOpens(d) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return `${Number(parts.day)}-${MONTHS[Number(parts.month) - 1]}, ${parts.hour}:${parts.minute}`;
}

/** Ochilishgacha qolgan vaqt: "2 kun 03:15:09" */
export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const hh = String(Math.floor((s % 86400) / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${d ? `${d} kun ` : ''}${hh}:${mm}:${ss}`;
}

/** <input type="datetime-local"> qiymati (Toshkent vaqti, UTC+5) */
export function toTashkentInput(d) {
  if (!d) return '';
  return new Date(new Date(d).getTime() + 5 * 3600e3).toISOString().slice(0, 16);
}
export function fromTashkentInput(v) {
  return v ? new Date(`${v}:00+05:00`).toISOString() : null;
}
