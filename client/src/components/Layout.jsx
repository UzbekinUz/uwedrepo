import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/App.jsx';
import { PinnedBar } from './Pinned.jsx';
import { LANGS, t } from '../lib/i18n.js';

const links = [
  ['/subjects', 'Fanlar'],
  ['/tutors', 'Repetitorlar'],
  ['/quizzes', 'Testlar'],
  ['/calendar', 'Nazoratlar'],
  ['/materials', 'Materiallar'],
];

function LangSwitch() {
  const { lang, changeLang } = useApp();
  return (
    <select className="cursor-pointer rounded-full bg-slate-100 py-2 pl-3 pr-7 text-xs font-bold uppercase text-slate-800" value={lang} onChange={(e) => changeLang(e.target.value)} aria-label="Language">
      {LANGS.map(([k, l]) => <option key={k} value={k} aria-label={l}>{k.toUpperCase()}</option>)}
    </select>
  );
}

/** Sarlavhadagi Premium havolasi: faol bo'lsa to'ldirilgan belgi */
function PremiumLink({ premium, compact }) {
  return (
    <Link to="/premium" aria-label="Premium" className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${premium ? 'bg-amber-400 text-amber-950 hover:bg-amber-300' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`} title={premium ? t('Premium faol') : t('Premium imkoniyatlar')}>
      ★{compact ? '' : ' Premium'}
    </Link>
  );
}

const initial = (name = '') => Array.from(name.trim())[0] || '?';

/** Kabinet menyusi: sarlavhada bitta tugma, ichida darslar, repetitor paneli, admin va chiqish (sarlavha siqilib qolmasin) */
function UserMenu({ user, tutorLabel, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const item = ({ isActive }) => `block rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-800 hover:bg-slate-100'}`;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="user-menu"
        className="flex h-11 items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 text-sm font-semibold text-slate-900 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50">
        <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{initial(user.firstName || user.name)}</span>
        {t('Kabinet')}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className={`transition ${open ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <nav id="user-menu" aria-label={t('Kabinet')} className="absolute right-0 top-full z-40 mt-2 w-60 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-200">
          <div className="truncate px-3 pb-2 pt-1 text-xs font-semibold text-slate-500">{user.name}</div>
          <NavLink to="/kabinet" className={item}>{t('Shaxsiy kabinet')}</NavLink>
          <NavLink to="/my" className={item}>{t('Darslarim')}</NavLink>
          <NavLink to="/tutor" className={item}>{tutorLabel}</NavLink>
          {user.role === 'admin' && <NavLink to="/admin" className={item}>Admin</NavLink>}
          <div className="my-1 border-t border-slate-100" />
          <button type="button" onClick={onLogout} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-100">{t('Chiqish')}</button>
        </nav>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, logout, meta } = useApp();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const { pathname } = useLocation();
  const cls = ({ isActive }) => `whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`;
  const out = () => { logout(); nav('/'); };
  const close = () => setOpen(false);
  const tutorLabel = user?.role === 'tutor' ? t('Repetitor paneli') : t("Repetitor bo'lish");
  const home = pathname === '/';
  const premium = !!user?.premiumUntil && new Date(user.premiumUntil) > new Date();

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      {meta?.banner && (
        <div role="status" className={`print:hidden px-4 py-2 text-center text-sm font-medium ${meta.banner.kind === 'warn' ? 'bg-amber-100 text-amber-950' : 'bg-brand-100 text-slate-900'}`}>{meta.banner.text}</div>
      )}
      <header className="sticky top-0 z-30 bg-white print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 text-xl font-extrabold tracking-tight text-field" onClick={close} aria-label="UWEDRepo">
            <img src="/logo-icon.png" width="36" height="36" alt="" className="h-9 w-9" />
            <span>UWED<span className="text-brand-600">Repo</span></span>
          </Link>
          <nav aria-label={t('Asosiy menyu')} className="hidden min-w-0 items-center gap-0.5 lg:flex">
            {links.map(([to, label]) => <NavLink key={to} to={to} className={cls}>{t(label)}</NavLink>)}
          </nav>
          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            <PremiumLink premium={premium} compact />
            <LangSwitch />
            {user ? (
              <UserMenu user={user} tutorLabel={tutorLabel} onLogout={out} />
            ) : (
              <>
                <Link to="/login" className="btn-ghost btn-sm">{t('Kirish')}</Link>
                <Link to="/register" className="btn-primary btn-sm">{t("Ro'yxatdan o'tish")}</Link>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <PremiumLink premium={premium} compact />
            <LangSwitch />
            <button className="rounded-full p-2 hover:bg-slate-100" onClick={() => setOpen(!open)} aria-label={t('Menyu')} aria-expanded={open}>
              <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
            </button>
          </div>
        </div>
        {open && (
          <div className="flex flex-col gap-1 bg-white px-4 pb-4 lg:hidden" onClick={close}>
            {links.map(([to, label]) => <NavLink key={to} to={to} className={cls}>{t(label)}</NavLink>)}
            {user ? (
              <>
                <NavLink to="/kabinet" className={cls}>{t('Shaxsiy kabinet')}</NavLink>
                <NavLink to="/my" className={cls}>{t('Darslarim')}</NavLink>
                <NavLink to="/tutor" className={cls}>{tutorLabel}</NavLink>
                {user.role === 'admin' && <NavLink to="/admin" className={cls}>Admin</NavLink>}
                <button className="btn-ghost mt-2" onClick={out}>{t('Chiqish')} ({user.name})</button>
              </>
            ) : (
              <><Link to="/login" className="btn-ghost mt-2">{t('Kirish')}</Link><Link to="/register" className="btn-primary">{t("Ro'yxatdan o'tish")}</Link></>
            )}
          </div>
        )}
      </header>

      <PinnedBar />
      <main className={home ? 'flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16'}>
        <motion.div key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}><Outlet /></motion.div>
      </main>

      <footer className="mt-24 bg-field text-slate-300 print:hidden">
        <div className="mx-auto max-w-6xl px-4 pb-6 pt-16 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <p className="max-w-sm text-base text-slate-300">{t('UWED talabalari uchun repetitorlar, materiallar va nazorat sanalari — bir joyda.')}</p>
            <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-white">
              {links.map(([to, label]) => <Link key={to} to={to} className="hover:text-brand-300">{t(label)}</Link>)}
              <Link to="/#qanday" className="hover:text-brand-300">{t('Qanday ishlaydi')}</Link>
              <Link to="/#savol" className="hover:text-brand-300">{t('Savol-javob')}</Link>
              <Link to="/survey" className="hover:text-brand-300">{t("So'rovnomada qatnashing")}</Link>
              <Link to="/premium" className="hover:text-brand-300">Premium</Link>
            </nav>
          </div>
          <div className="select-none pt-14 text-[clamp(3.5rem,17vw,15rem)] font-extrabold leading-[0.85] tracking-[-0.05em] text-brand-600" aria-hidden="true"><span className="text-slate-300">UWED</span>Repo</div>
        </div>
      </footer>
    </div>
  );
}
