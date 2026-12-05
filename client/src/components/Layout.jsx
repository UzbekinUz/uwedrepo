import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '../context/App.jsx';
import { LANGS, t } from '../lib/i18n.js';

const links = [
  ['/subjects', 'Fanlar'],
  ['/tutors', 'Repetitorlar'],
  ['/quizzes', 'Testlar'],
  ['/calendar', 'Nazoratlar'],
  ['/materials', 'Materiallar'],
];

/** Til almashtirgich: uchta tugma (UZ / RU / EN) — bitta bosishda */
function LangSwitch() {
  const { lang, changeLang } = useApp();
  return (
    <div role="group" aria-label="Language" className="flex rounded-lg bg-slate-100 p-0.5">
      {LANGS.map(([k, l]) => (
        <button key={k} type="button" onClick={() => changeLang(k)} aria-pressed={lang === k} title={l}
          className={`min-h-[32px] rounded-md px-2.5 text-xs font-bold uppercase transition ${lang === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>
          {k}
        </button>
      ))}
    </div>
  );
}

/** Sarlavhadagi Premium havolasi: faol bo'lsa to'ldirilgan belgi */
function PremiumLink({ premium, compact }) {
  return (
    <Link to="/premium" aria-label="Premium" className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${premium ? 'bg-amber-400 text-amber-950 hover:bg-amber-300' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`} title={premium ? t('Premium faol') : t('Premium imkoniyatlar')}>
      ★{compact ? '' : ' Premium'}
    </Link>
  );
}

function Logo({ onClick }) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5 font-display text-xl font-bold tracking-tight text-slate-900" onClick={onClick} aria-label="UWEDRepo">
      <img src="/logo-icon.png" width="36" height="36" alt="" className="h-9 w-9" />
      <span>UWED<span className="text-brand-600">Repo</span></span>
    </Link>
  );
}

const initial = (name = '') => Array.from(name.trim())[0] || '?';

export default function Layout() {
  const { user, logout, meta } = useApp();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const { pathname } = useLocation();
  const cls = ({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700 hover:bg-slate-100'}`;
  const close = () => setOpen(false);
  const tutorLabel = user?.role === 'tutor' ? t('Repetitor paneli') : t("Repetitor bo'lish");
  const home = pathname === '/';
  const premium = !!user?.premiumUntil && new Date(user.premiumUntil) > new Date();
  const out = () => { logout(); nav('/'); };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      {meta?.banner && (
        <div role="status" className={`print:hidden px-4 py-2 text-center text-sm font-medium ${meta.banner.kind === 'warn' ? 'bg-amber-100 text-amber-950' : 'bg-brand-100 text-slate-900'}`}>{meta.banner.text}</div>
      )}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo onClick={close} />
          <nav aria-label={t('Asosiy menyu')} className="hidden items-center gap-0.5 lg:flex">
            {links.map(([to, label]) => <NavLink key={to} to={to} className={cls}>{t(label)}</NavLink>)}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            <PremiumLink premium={premium} compact />
            <LangSwitch />
            {user ? (
              <>
                {user.role === 'tutor' && <NavLink to="/tutor" className={cls}>{tutorLabel}</NavLink>}
                {user.role === 'admin' && <NavLink to="/admin" className={cls}>Admin</NavLink>}
                <NavLink to="/kabinet" className={({ isActive }) => `flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold ring-1 ring-inset transition ${isActive ? 'bg-brand-50 text-brand-700 ring-brand-600' : 'text-slate-800 ring-slate-300 hover:bg-slate-50'}`}>
                  <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{initial(user.firstName || user.name)}</span>
                  {t('Kabinet')}
                </NavLink>
                <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={out} aria-label={t('Chiqish')} title={t('Chiqish')}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5" /><path d="M5 12h11" /></svg>
                </button>
              </>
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
            <button className="rounded-lg p-2 hover:bg-slate-100" onClick={() => setOpen(!open)} aria-label={t('Menyu')} aria-expanded={open}>
              <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
            </button>
          </div>
        </div>
        {open && (
          <div className="flex flex-col gap-1 border-t border-slate-100 bg-white px-4 pb-4 pt-2 lg:hidden" onClick={close}>
            {user && <NavLink to="/kabinet" className={cls}>{t('Shaxsiy kabinet')}</NavLink>}
            {links.map(([to, label]) => <NavLink key={to} to={to} className={cls}>{t(label)}</NavLink>)}
            {user ? (
              <>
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

      <main className={home ? 'flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16'}>
        <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: 'easeOut' }}><Outlet /></motion.div>
      </main>

      <footer className="mt-24 border-t border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-10 px-4 py-12 sm:px-6">
          <div className="max-w-sm space-y-3">
            <Logo />
            <p className="text-sm leading-relaxed text-slate-600">{t('UWED talabalari uchun repetitorlar, materiallar va nazorat sanalari — bir joyda.')}</p>
          </div>
          <div className="flex flex-wrap gap-x-16 gap-y-8">
            <nav aria-label={t("O'qish")} className="flex flex-col gap-2.5 text-sm">
              <span className="eyebrow">{t("O'qish")}</span>
              {links.map(([to, label]) => <Link key={to} to={to} className="text-slate-800 hover:text-brand-700">{t(label)}</Link>)}
            </nav>
            <nav aria-label="UWEDRepo" className="flex flex-col gap-2.5 text-sm">
              <span className="eyebrow">UWEDRepo</span>
              <Link to="/#qanday" className="text-slate-800 hover:text-brand-700">{t('Qanday ishlaydi')}</Link>
              <Link to="/#savol" className="text-slate-800 hover:text-brand-700">{t('Savol-javob')}</Link>
              <Link to="/tutor" className="text-slate-800 hover:text-brand-700">{tutorLabel}</Link>
              <Link to="/premium" className="text-slate-800 hover:text-brand-700">Premium</Link>
              <Link to="/survey" className="text-slate-800 hover:text-brand-700">{t("So'rovnomada qatnashing")}</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
