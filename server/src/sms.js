import { config } from './config.js';
import { maskPhone } from './middleware/util.js';

/**
 * SMS yuborish. Provayderlar:
 *  - "log": kod server logiga yoziladi (faqat lokal ishlab chiqish; productionda ishlamaydi)
 *  - "eskiz": Eskiz.uz API (ESKIZ_EMAIL, ESKIZ_PASSWORD, ESKIZ_FROM). Eskiz matn shablonini oldindan tasdiqlatishni talab qiladi.
 */
export const smsEnabled = () => (config.smsProvider === 'log' && !config.isProd) || (config.smsProvider === 'eskiz' && !!config.eskiz.email);

let eskizToken = '';
async function eskizLogin() {
  const body = new URLSearchParams({ email: config.eskiz.email, password: config.eskiz.password });
  const r = await fetch(`${config.eskiz.api}/auth/login`, { method: 'POST', body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.data?.token) throw new Error(`Eskiz login: ${r.status}`);
  eskizToken = j.data.token;
}

async function eskizSend(phone, text, retry = true) {
  if (!eskizToken) await eskizLogin();
  const body = new URLSearchParams({ mobile_phone: phone.replace(/\D/g, ''), message: text, from: config.eskiz.from });
  const r = await fetch(`${config.eskiz.api}/message/sms/send`, { method: 'POST', headers: { Authorization: `Bearer ${eskizToken}` }, body });
  if (r.status === 401 && retry) {
    eskizToken = '';
    return eskizSend(phone, text, false);
  }
  if (!r.ok) throw new Error(`Eskiz send: ${r.status}`);
}

export const sentLog = []; // testlar uchun

export async function sendSms(phone, text) {
  if (config.smsProvider === 'eskiz') return eskizSend(phone, text);
  if (config.smsProvider === 'log' && !config.isProd) {
    sentLog.push({ phone, text });
    if (!config.isTest) console.log(`[sms] ${maskPhone(phone)}: ${text}`);
    return;
  }
  throw new Error('SMS provayder sozlanmagan');
}
