import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { t } from '../lib/i18n.js';

export function Spinner() {
  return <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-brand-600" role="status" aria-label="Loading" /></div>;
}

export const ErrorBox = ({ error }) => error ? <div role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{t(error)}</div> : null;
export const Empty = ({ children }) => <div className="card px-6 py-16 text-center text-base text-slate-600">{children}</div>;

export function Stars({ value = 0, count, size = 'text-base' }) {
  return (
    <span className={`inline-flex items-center gap-1 ${size}`} aria-label={`${t('Reyting')} ${value} / 5`}>
      <span className="text-amber-400">{'★'.repeat(Math.round(value))}<span className="text-slate-300">{'★'.repeat(5 - Math.round(value))}</span></span>
      {count != null && <span className="text-xs text-slate-500">{count ? `${value.toFixed(1)} (${count})` : t("Hali baho yo'q")}</span>}
    </span>
  );
}

/** Bosh sahifadagi fon: kosmik (yashil tumanlik) rasm, ustidan matn o'qilishi uchun to'q qatlam */
export function HeroBg() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[url('/space-tall.jpg')] bg-cover bg-center sm:bg-[url('/space-wide.jpg')]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-field/85 via-field/55 to-field/30" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_15%,rgba(94,224,210,0.14),transparent_55%)]" />
    </>
  );
}

/** Sahifa sarlavhasi: oq to'liq kenglikdagi bant, ostida ingichka chiziq. back = { to, label } */
export function PageTitle({ title, sub, children, back }) {
  return (
    <section className="relative left-1/2 -mt-12 mb-10 w-screen -translate-x-1/2 border-b border-slate-200 bg-white sm:-mt-16 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-4 py-8 sm:px-6 sm:py-10">
        <div className="max-w-3xl">
          {back && (
            <nav aria-label={t("Yo'l")} className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <Link to="/" className="hover:text-brand-700">{t('Bosh sahifa')}</Link>
              <span aria-hidden="true">/</span>
              <Link to={back.to} className="font-semibold text-brand-700 hover:text-brand-600">{back.label}</Link>
            </nav>
          )}
          <h1 className="font-display text-[clamp(1.9rem,4vw,2.75rem)] font-bold leading-[1.08] tracking-[-0.02em] text-slate-900">{title}</h1>
          {sub && <p className="mt-3 text-base text-slate-600 sm:text-lg">{sub}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

/** Tablar: chiziq o'rniga to'ldirilgan faol holat */
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="chip-row mb-8" role="tablist">
      {tabs.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`choice whitespace-nowrap ${value === k ? 'choice-on' : ''}`}>{l}</button>
      ))}
    </div>
  );
}

/** Ma'lumot yuklash uchun oddiy hook */
export function useFetch(path, deps = []) {
  const [state, set] = useState({ data: null, error: '', loading: true });
  useEffect(() => {
    let off = false;
    set((s) => ({ ...s, loading: true }));
    api(path).then((data) => !off && set({ data, error: '', loading: false })).catch((e) => !off && set({ data: null, error: e.message, loading: false }));
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  return state;
}

export function Select({ value, onChange, children, ...p }) {
  return <select className="input" value={value} onChange={(e) => onChange(e.target.value)} {...p}>{children}</select>;
}

export function Field({ label, children }) {
  return <label className="block"><span className="label">{t(label)}</span>{children}</label>;
}
