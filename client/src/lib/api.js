import { initData } from './tg.js';

/** Lokal sinov: /app?dev_user=123 — server DEV_AUTH=1 bo'lsa, Telegram'siz ochiladi */
function devUser() {
  try {
    const q = new URLSearchParams(location.search).get('dev_user');
    if (q) sessionStorage.setItem('dev_user', q);
    return sessionStorage.getItem('dev_user') || '';
  } catch {
    return '';
  }
}

export class ApiError extends Error {
  constructor(status, data) {
    super(data?.error || 'Xatolik yuz berdi');
    this.status = status;
    this.data = data || {};
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (path.startsWith('/app')) {
    const d = initData();
    if (d) headers['X-Telegram-Init-Data'] = d;
    else if (devUser()) headers['X-Dev-User'] = devUser();
  }
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, { error: "Internet aloqasini tekshiring" });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const qs = (obj) => {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => v !== '' && v != null && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
