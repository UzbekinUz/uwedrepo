import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { t } from '../lib/i18n.js';
import { countdown, fmtOpens } from '../lib/opens.js';

// Qadalgan test bir marta olinadi va hamma joyda ishlatiladi
let cache;
export function usePinned() {
  const [p, setP] = useState(cache?.data ?? null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!cache) cache = { promise: api('/pinned').then((d) => { cache.data = d; return d; }).catch(() => null) };
    cache.promise.then(setP);
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  if (!p) return null;
  const opens = p.opensAt ? new Date(p.opensAt).getTime() : 0;
  return { ...p, waiting: opens > now, left: opens - now };
}

const Pin = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14.5 2.5l7 7-2.1 1.1-3.6 3.6.4 4.6-1.6 1.6-4.2-4.2L5 21.6 3.4 20l5.4-5.4-4.2-4.2 1.6-1.6 4.6.4 3.6-3.6z" /></svg>
);

/** Sarlavha ostidagi chiziq: har sahifada (test sahifasining o'zidan tashqari) */
export function PinnedBar() {
  const p = usePinned();
  const { pathname } = useLocation();
  if (!p || pathname === `/quizzes/${p._id}` || pathname === '/') return null;
  return (
    <Link to={`/quizzes/${p._id}`} className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-field px-4 py-2.5 text-center text-sm text-white transition hover:bg-[#123334] print:hidden">
      <span className="flex items-center gap-1.5 font-semibold text-brand-300"><Pin />{p.title}</span>
      <span className="text-slate-300">{p.waiting ? t('{d} da boshlanadi', { d: fmtOpens(p.opensAt) }) : t('Test ochiq')}</span>
      {p.waiting && <span className="font-bold tabular-nums text-white">{countdown(p.left)}</span>}
      <span className="rounded-full bg-brand-300 px-3 py-1 text-xs font-bold text-slate-900">{p.waiting ? t('Ochish →') : t('Hozir yechish →')}</span>
    </Link>
  );
}

/** Bosh sahifada: katta qadalgan karta */
export function PinnedCard() {
  const p = usePinned();
  if (!p) return null;
  return (
    <section className="relative overflow-hidden border-b border-brand-300/20 bg-[#0B1F20] text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-4 py-6 sm:px-6 sm:py-7">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-950"><Pin />{t('Qadalgan')}</span>
          <h2 className="mt-2 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{p.title}</h2>
          <p className="mt-1 text-sm text-slate-300">
            {[p.subject, t('{n} ta savol', { n: p.count }), p.timeLimit ? t('{n} daqiqa', { n: p.timeLimit }) : '', p.singleAttempt ? t('bir marta yechiladi') : ''].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {p.waiting && (
            <div className="text-right">
              <div className="text-xs font-semibold uppercase tracking-wider text-brand-300">{t('{d} da boshlanadi', { d: fmtOpens(p.opensAt) })}</div>
              <div className="text-3xl font-extrabold tabular-nums">{countdown(p.left)}</div>
            </div>
          )}
          <Link to={`/quizzes/${p._id}`} className="btn bg-brand-300 px-7 py-3 text-base text-slate-900 hover:bg-white">{p.waiting ? t('Testni ochish') : t('Testni boshlash')}</Link>
        </div>
      </div>
    </section>
  );
}
