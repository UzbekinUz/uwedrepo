// Telegram WebApp SDK: faqat Mini App sahifalarida yuklanadi
let loading = null;

export function loadTelegram() {
  if (window.Telegram?.WebApp) return Promise.resolve(window.Telegram.WebApp);
  if (!loading) {
    loading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://telegram.org/js/telegram-web-app.js';
      s.onload = () => resolve(window.Telegram?.WebApp || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
      setTimeout(() => resolve(window.Telegram?.WebApp || null), 4000);
    });
  }
  return loading;
}

export const webApp = () => window.Telegram?.WebApp || null;
export const initData = () => webApp()?.initData || '';
export const inTelegram = () => !!initData();

/** Telegram mavzusi: tungi rejimda fon va matn Telegram'dan, brend ranglari o'zgarmaydi */
export function applyTheme() {
  const w = webApp();
  const root = document.documentElement;
  const p = w?.themeParams || {};
  const dark = w?.colorScheme === 'dark';
  root.classList.toggle('dark', dark);
  const set = (k, v) => v && root.style.setProperty(k, v);
  if (dark) {
    set('--bg', p.bg_color || '#0F172A');
    set('--bg2', p.secondary_bg_color || '#1E293B');
    set('--text', p.text_color || '#F1F5F9');
    set('--hint', p.hint_color || '#94A3B8');
    set('--line', 'rgba(148,163,184,.25)');
  }
  w?.setHeaderColor?.(dark ? p.bg_color || '#0F172A' : '#12355B');
  w?.setBackgroundColor?.(dark ? p.bg_color || '#0F172A' : '#FFFFFF');
}

export const haptic = (kind = 'light') => webApp()?.HapticFeedback?.impactOccurred?.(kind);
export const hapticOk = () => webApp()?.HapticFeedback?.notificationOccurred?.('success');
export const hapticErr = () => webApp()?.HapticFeedback?.notificationOccurred?.('error');

/** Telegram'ning "Orqaga" tugmasi */
export function setBack(handler) {
  const b = webApp()?.BackButton;
  if (!b) return () => {};
  if (!handler) {
    b.hide();
    return () => {};
  }
  b.onClick(handler);
  b.show();
  return () => {
    b.offClick(handler);
    b.hide();
  };
}

/** Mijoz telefonini so'rash (Bot API 6.9+): kontakt botga keladi va server uni saqlaydi */
export function requestContact() {
  const w = webApp();
  if (!w?.requestContact) return Promise.resolve(false);
  return new Promise((resolve) => w.requestContact((ok) => resolve(!!ok)));
}

export function openLink(url) {
  const w = webApp();
  if (w?.openTelegramLink && url.startsWith('https://t.me/')) return w.openTelegramLink(url);
  if (w?.openLink) return w.openLink(url);
  window.open(url, '_blank', 'noopener');
}
