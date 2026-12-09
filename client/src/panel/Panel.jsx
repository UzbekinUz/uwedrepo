import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Alert, Button, cx, Field, Input, Loading, Select } from '../ui.jsx';
import Login from './Login.jsx';
import Today from './Today.jsx';
import Bookings from './Bookings.jsx';
import Catalog from './Catalog.jsx';
import Settings from './Settings.jsx';

export const CATEGORIES = { barbershop: 'Sartaroshxona', beauty: "Go'zallik saloni", dental: 'Tish klinikasi', clinic: 'Klinika', spa: 'Massaj / SPA', other: 'Boshqa' };

const SessionCtx = createContext(null);
export const useSession = () => useContext(SessionCtx);
const BizCtx = createContext(null);
export const useBiz = () => useContext(BizCtx);

export default function Panel() {
  const [session, setSession] = useState(undefined);
  const reload = useCallback(() => api('/auth/me').then(setSession).catch(() => setSession(null)), []);
  useEffect(() => {
    document.title = 'Navbatuz — panel';
    reload();
  }, [reload]);
  if (session === undefined) return <Loading />;
  if (!session) return <Login onDone={setSession} />;
  return (
    <SessionCtx.Provider value={{ session, reload, logout: async () => { await api('/auth/logout', { method: 'POST', body: {} }); setSession(null); } }}>
      <Routes>
        <Route path="b/:bid/*" element={<BusinessShell />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </SessionCtx.Provider>
  );
}

/** Biznes tanlash: bitta bo'lsa — darhol ochiladi; yo'q bo'lsa — yaratish */
function Home() {
  const { session, logout } = useSession();
  const list = session.memberships;
  if (list.length === 1) return <Navigate to={`/panel/b/${list[0].business.id}`} replace />;
  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Salom, {session.user.name || 'foydalanuvchi'}</h1>
        <Button kind="ghost" size="sm" onClick={logout}>Chiqish</Button>
      </div>
      {list.length > 0 && (
        <div className="mt-6 space-y-2">
          {list.map((m) => (
            <NavLink key={m.business.id} to={`/panel/b/${m.business.id}`} className="flex min-h-[56px] items-center justify-between rounded-2xl bg-surface px-4 hover:bg-navy-50">
              <span className="font-medium">{m.business.name}</span>
              <span className="text-sm text-muted">{{ owner: 'Ega', admin: 'Administrator', staff: 'Usta' }[m.role]}</span>
            </NavLink>
          ))}
        </div>
      )}
      <CreateBusiness first={!list.length} />
    </div>
  );
}

function CreateBusiness({ first }) {
  const { reload } = useSession();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', category: 'barbershop', address: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(first);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (!open) return <Button kind="secondary" className="mt-6 w-full" onClick={() => setOpen(true)}>+ Yangi biznes</Button>;
  return (
    <form
      className="mt-8 space-y-4 rounded-2xl border border-line p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          const r = await api('/admin/businesses', { method: 'POST', body: f });
          await reload();
          navigate(`/panel/b/${r.business.id}`);
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <h2 className="text-lg font-semibold">{first ? 'Biznesingizni qo\'shing' : 'Yangi biznes'}</h2>
        <p className="mt-1 text-sm text-muted">Keyin 3 qadam: xizmatlar, xodimlar va ish grafigi.</p>
      </div>
      {error && <Alert>{error}</Alert>}
      <Field label="Nomi"><Input required minLength={2} value={f.name} onChange={set('name')} placeholder="Barber House" /></Field>
      <Field label="Turi">
        <Select value={f.category} onChange={set('category')}>
          {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label="Manzil"><Input value={f.address} onChange={set('address')} placeholder="Chilonzor, 9-kvartal" /></Field>
      <Field label="Telefon"><Input type="tel" value={f.phone} onChange={set('phone')} placeholder="+998 90 123 45 67" /></Field>
      <Button type="submit" className="w-full" loading={busy}>Qo'shish</Button>
    </form>
  );
}

/* ---------- bitta biznes: menyu (mobilda pastda 4 bo'lim) ---------- */
function BusinessShell() {
  const { bid } = useParams();
  const { session } = useSession();
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api(`/admin/b/${bid}`).then(setState).catch((e) => setError(e.message)), [bid]);
  useEffect(() => {
    setState(null);
    load();
  }, [load]);
  if (error) return <div className="mx-auto max-w-md p-4"><Alert>{error}</Alert><NavLink to="/panel" className="mt-4 block text-navy underline">← Bizneslar</NavLink></div>;
  if (!state) return <Loading />;
  const manager = state.role !== 'staff';
  const nav = [
    ['', 'Bugun', '🗓'],
    ['bookings', 'Bronlar', '📋'],
    ...(manager ? [['catalog', 'Xizmatlar', '✂️'], ['settings', 'Sozlamalar', '⚙️']] : []),
  ];
  return (
    <BizCtx.Provider value={{ ...state, bid, reload: load, manager, base: `/panel/b/${bid}` }}>
      <div className="min-h-[100dvh] bg-white pb-[72px] md:pb-0 md:pl-56">
        {/* desktop: chap menyu */}
        <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-line bg-surface p-3 md:flex">
          <div className="mb-4 px-2 pt-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Navbatuz</p>
            <p className="truncate font-semibold text-navy">{state.business.name}</p>
          </div>
          {nav.map(([to, label, icon]) => (
            <NavLink key={to} end={!to} to={to ? `/panel/b/${bid}/${to}` : `/panel/b/${bid}`} className={({ isActive }) => cx('flex min-h-[44px] items-center gap-3 rounded-xl px-3 font-medium', isActive ? 'bg-navy text-white' : 'text-ink hover:bg-white')}>
              <span aria-hidden>{icon}</span>
              {label}
            </NavLink>
          ))}
          {session.memberships.length > 1 && <NavLink to="/panel" className="mt-auto px-3 py-2 text-sm text-muted hover:text-navy">↔ Boshqa biznes</NavLink>}
        </aside>
        <Routes>
          <Route index element={<Today />} />
          <Route path="bookings" element={<Bookings />} />
          {manager && <Route path="catalog/*" element={<Catalog />} />}
          {manager && <Route path="settings" element={<Settings />} />}
          <Route path="*" element={<Navigate to={`/panel/b/${bid}`} replace />} />
        </Routes>
        {/* mobil: pastki menyu */}
        <nav className="fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden" style={{ gridTemplateColumns: `repeat(${nav.length}, 1fr)` }}>
          {nav.map(([to, label, icon]) => (
            <NavLink key={to} end={!to} to={to ? `/panel/b/${bid}/${to}` : `/panel/b/${bid}`} className={({ isActive }) => cx('flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-xs font-medium', isActive ? 'text-navy' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  <span aria-hidden className={cx('text-lg', !isActive && 'opacity-60 grayscale')}>{icon}</span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </BizCtx.Provider>
  );
}

export function PageHeader({ title, children }) {
  const { business } = useBiz();
  return (
    <header className="sticky top-0 z-30 flex min-h-[56px] items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur">
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-muted md:hidden">{business.name}</p>
        <h1 className="truncate text-lg font-semibold">{title}</h1>
      </div>
      {children}
    </header>
  );
}
