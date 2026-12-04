import { useState } from 'react';
import { useApp } from '../context/App.jsx';
import { api } from '../api.js';
import { t } from '../lib/i18n.js';

const Star = ({ on, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />
  </svg>
);

/** Fanni kuzatish: yulduzcha. Kuzatilgan fanga yangi material tasdiqlansa, Telegram'da xabar keladi.
 *  label — matnli variant (fan sahifasi sarlavhasi uchun); aks holda faqat yulduzcha. */
export function FollowButton({ subjectId, name, label = false, className = '' }) {
  const { user, setFollowed } = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!user || !subjectId) return null;
  const on = (user.followedSubjects || []).includes(String(subjectId));

  const toggle = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const r = await api(`/me/follows/${subjectId}`, { method: on ? 'DELETE' : 'PUT' });
      setFollowed(r.followedSubjects);
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  const aria = on ? t("«{s}» fanini kuzatishni to'xtatish", { s: name }) : t('«{s}» fanini kuzatish', { s: name });
  const hint = err ? t(err) : on ? t("Kuzatyapsiz: yangi material qo'shilsa Telegram'da xabar keladi") : t("Kuzatish: yangi material qo'shilsa Telegram'da xabar olasiz");

  if (label) {
    return (
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={on} title={hint}
        className={`btn ${on ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600 hover:bg-brand-100' : 'bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50'} ${className}`}>
        <span className={on ? 'text-brand-600' : 'text-slate-500'}><Star on={on} size={18} /></span>
        {on ? t('Kuzatyapsiz') : t('Fanni kuzatish')}
        {err && <span className="sr-only" role="alert">{t(err)}</span>}
      </button>
    );
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={on} aria-label={aria} title={hint}
      className={`relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition disabled:opacity-60 ${on ? 'bg-brand-50 text-brand-600 hover:bg-brand-100' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'} ${err ? 'ring-2 ring-red-300' : ''} ${className}`}>
      <Star on={on} />
      {err && <span className="sr-only" role="alert">{t(err)}</span>}
    </button>
  );
}
