import { useCallback, useEffect, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { api } from '../lib/api.js';
import { money } from '../lib/format.js';
import { Alert, Avatar, Badge, Button, cx, Empty, Field, Input, Loading, Sheet, TimeSelect, Toggle } from '../ui.jsx';
import { PageHeader, useBiz } from './Panel.jsx';

/** "Xizmatlar" bo'limi: xizmatlar va xodimlar (grafik, dam olish kunlari, taklif havolasi) */
export default function Catalog() {
  const { base } = useBiz();
  return (
    <>
      <PageHeader title="Xizmatlar va xodimlar" />
      <div className="px-4 pt-3">
        <div className="grid grid-cols-2 rounded-xl bg-surface p-1 sm:max-w-xs">
          {[['', 'Xizmatlar'], ['staff', 'Xodimlar']].map(([to, l]) => (
            <NavLink key={to} end to={to ? `${base}/catalog/${to}` : `${base}/catalog`} className={({ isActive }) => cx('flex min-h-[40px] items-center justify-center rounded-lg text-sm font-medium', isActive ? 'bg-white text-navy shadow-sm' : 'text-muted')}>
              {l}
            </NavLink>
          ))}
        </div>
      </div>
      <Routes>
        <Route index element={<Services />} />
        <Route path="staff" element={<StaffList />} />
      </Routes>
    </>
  );
}

/* ================= Xizmatlar ================= */
const emptyService = { nameUz: '', nameRu: '', category: '', durationMin: 30, bufferMin: 0, price: 0, isActive: true };

function Services() {
  const { bid, reload } = useBiz();
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => api(`/admin/b/${bid}/services`).then((r) => setList(r.services)), [bid]);
  useEffect(() => {
    load();
  }, [load]);
  if (!list) return <Loading />;
  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{list.length} ta xizmat</p>
        <Button size="sm" onClick={() => setEdit({ ...emptyService })}>+ Xizmat</Button>
      </div>
      {!list.length && <Empty>Birinchi xizmatni qo'shing: masalan, «Soch olish», 45 daqiqa, 80 000 so'm.</Empty>}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {list.map((s) => (
          <li key={s.id}>
            <button onClick={() => setEdit(s)} className="flex min-h-[60px] w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.nameUz}{s.nameRu && <span className="font-normal text-muted"> / {s.nameRu}</span>}</span>
                <span className="block text-sm text-muted">
                  {s.category && `${s.category} · `}
                  {s.durationMin} daq{s.bufferMin > 0 && ` + ${s.bufferMin} tanaffus`}
                </span>
              </span>
              {!s.isActive && <Badge>Yashirin</Badge>}
              <span className="font-semibold tabular">{money(s.price)}</span>
            </button>
          </li>
        ))}
      </ul>
      <ServiceSheet value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); reload(); }} />
    </div>
  );
}

function ServiceSheet({ value, onClose, onSaved }) {
  const { bid } = useBiz();
  const [f, setF] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setF(value);
    setError('');
  }, [value]);
  if (!value || !f) return null;
  const num = (k) => (e) => setF({ ...f, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 });
  const save = async () => {
    setBusy(true);
    setError('');
    const body = { nameUz: f.nameUz, nameRu: f.nameRu, category: f.category, durationMin: f.durationMin, bufferMin: f.bufferMin, price: f.price, isActive: f.isActive };
    try {
      if (f.id) await api(`/admin/b/${bid}/services/${f.id}`, { method: 'PATCH', body });
      else await api(`/admin/b/${bid}/services`, { method: 'POST', body });
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`«${f.nameUz}» o'chirilsinmi? Mavjud bronlar saqlanadi.`)) return;
    await api(`/admin/b/${bid}/services/${f.id}`, { method: 'DELETE' });
    onSaved();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={f.id ? 'Xizmatni tahrirlash' : 'Yangi xizmat'}
      footer={
        <div className="flex gap-2">
          {f.id && <Button kind="danger" onClick={remove}>O'chirish</Button>}
          <Button className="flex-1" loading={busy} disabled={!f.nameUz} onClick={save}>Saqlash</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Field label="Nomi (o'zbekcha)"><Input value={f.nameUz} onChange={(e) => setF({ ...f, nameUz: e.target.value })} placeholder="Soch olish" autoFocus /></Field>
        <Field label="Nomi (ruscha)" hint="Bo'sh bo'lsa, o'zbekchasi ko'rsatiladi"><Input value={f.nameRu} onChange={(e) => setF({ ...f, nameRu: e.target.value })} placeholder="Стрижка" /></Field>
        <Field label="Guruh" hint="Mijozga guruhlab ko'rsatiladi, masalan «Soch», «Soqol»"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Davomiyligi, daq" hint="5 ga karrali"><Input inputMode="numeric" value={f.durationMin} onChange={num('durationMin')} /></Field>
          <Field label="Tanaffus (bufer), daq" hint="Keyingi mijozgacha"><Input inputMode="numeric" value={f.bufferMin} onChange={num('bufferMin')} /></Field>
        </div>
        <Field label="Narxi, so'm"><Input inputMode="numeric" value={f.price ? f.price.toLocaleString('ru-RU') : ''} onChange={num('price')} placeholder="0" /></Field>
        <Toggle checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Mijozlarga ko'rsatilsin" />
      </div>
    </Sheet>
  );
}

/* ================= Xodimlar ================= */
function StaffList() {
  const { bid, reload } = useBiz();
  const [list, setList] = useState(null);
  const [services, setServices] = useState([]);
  const [edit, setEdit] = useState(null);
  const load = useCallback(
    () => Promise.all([api(`/admin/b/${bid}/staff`), api(`/admin/b/${bid}/services`)]).then(([a, b]) => {
      setList(a.staff);
      setServices(b.services);
    }),
    [bid]
  );
  useEffect(() => {
    load();
  }, [load]);
  if (!list) return <Loading />;
  const done = () => {
    load();
    reload();
  };
  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{list.length} ta xodim</p>
        <Button size="sm" onClick={() => setEdit({ new: true })}>+ Xodim</Button>
      </div>
      {!list.length && <Empty>Ustalarni qo'shing. Bitta o'zingiz ishlasangiz — o'zingizni qo'shing.</Empty>}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {list.map((s) => (
          <li key={s.id}>
            <button onClick={() => setEdit(s)} className="flex min-h-[64px] w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface">
              <Avatar name={s.name} url={s.photoUrl} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.name}</span>
                <span className="block truncate text-sm text-muted">
                  {s.workingHours.length ? `${s.workingHours.length} ish kuni` : 'Grafik yo\'q'} · {s.services.length} xizmat
                </span>
              </span>
              {s.linked ? <Badge kind="ok">Telegram ✓</Badge> : <Badge>Ulanmagan</Badge>}
              {!s.isActive && <Badge>Faol emas</Badge>}
            </button>
          </li>
        ))}
      </ul>
      {edit && <StaffSheet staff={edit.new ? null : edit} services={services} onClose={() => setEdit(null)} onSaved={(s) => { done(); if (s) setEdit(s); else setEdit(null); }} />}
    </div>
  );
}

const DAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

function StaffSheet({ staff, services, onClose, onSaved }) {
  const { bid } = useBiz();
  const isNew = !staff;
  const [tab, setTab] = useState('main');
  const [f, setF] = useState(() => ({ name: staff?.name || '', photoUrl: staff?.photoUrl || '', services: staff?.services || services.map((s) => s.id), isActive: staff?.isActive ?? true }));
  const [hours, setHours] = useState(() => {
    const by = new Map((staff?.workingHours || [1, 2, 3, 4, 5, 6].map((day) => ({ day, from: '09:00', to: '19:00', breaks: [{ from: '13:00', to: '14:00' }] }))).map((h) => [h.day, h]));
    return [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, on: by.has(day), from: by.get(day)?.from || '09:00', to: by.get(day)?.to || '19:00', brk: !!by.get(day)?.breaks?.length, bFrom: by.get(day)?.breaks?.[0]?.from || '13:00', bTo: by.get(day)?.breaks?.[0]?.to || '14:00' }));
  });
  const [timeOff, setTimeOff] = useState(staff?.timeOff || []);
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const run = async (fn, msg) => {
    setBusy(true);
    setError('');
    setOk('');
    try {
      await fn();
      if (msg) setOk(msg);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const hoursBody = () => hours.filter((h) => h.on).map((h) => ({ day: h.day, from: h.from, to: h.to, breaks: h.brk ? [{ from: h.bFrom, to: h.bTo }] : [] }));

  const saveMain = () =>
    run(async () => {
      if (isNew) {
        const r = await api(`/admin/b/${bid}/staff`, { method: 'POST', body: { ...f, workingHours: hoursBody() } });
        onSaved(r.staff);
      } else {
        await api(`/admin/b/${bid}/staff/${staff.id}`, { method: 'PATCH', body: f });
        onSaved();
      }
    });
  const saveHours = () => run(async () => {
    await api(`/admin/b/${bid}/staff/${staff.id}/hours`, { method: 'PUT', body: { workingHours: hoursBody() } });
  }, 'Grafik saqlandi');
  const saveTimeOff = (list) => run(async () => {
    const r = await api(`/admin/b/${bid}/staff/${staff.id}/time-off`, { method: 'PUT', body: { timeOff: list.map(({ from, to, note }) => ({ from, to, note })) } });
    setTimeOff(r.staff.timeOff);
  }, 'Saqlandi');
  const setH = (i, patch) => setHours(hours.map((h, j) => (j === i ? { ...h, ...patch } : h)));

  return (
    <Sheet open onClose={onClose} title={isNew ? 'Yangi xodim' : staff.name}>
      {!isNew && (
        <div className="mb-4 grid grid-cols-3 rounded-xl bg-surface p-1" role="tablist">
          {[['main', 'Asosiy'], ['hours', 'Grafik'], ['off', 'Dam olish']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('min-h-[40px] rounded-lg text-sm font-medium', tab === k ? 'bg-white text-navy shadow-sm' : 'text-muted')}>{l}</button>
          ))}
        </div>
      )}
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        {ok && <Alert kind="ok">{ok}</Alert>}

        {tab === 'main' && (
          <>
            <Field label="Ismi"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus={isNew} /></Field>
            <Field label="Rasm havolasi (https)" hint="Ixtiyoriy"><Input value={f.photoUrl} onChange={(e) => setF({ ...f, photoUrl: e.target.value })} placeholder="https://…" /></Field>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Bajaradigan xizmatlari</legend>
              {!services.length && <p className="text-sm text-muted">Avval xizmat qo'shing.</p>}
              <div className="space-y-1">
                {services.map((s) => (
                  <label key={s.id} className="flex min-h-[44px] items-center gap-3 rounded-lg px-1 hover:bg-surface">
                    <input type="checkbox" className="h-5 w-5 accent-[#12355B]" checked={f.services.includes(s.id)} onChange={(e) => setF({ ...f, services: e.target.checked ? [...f.services, s.id] : f.services.filter((x) => x !== s.id) })} />
                    <span className="text-sm">{s.nameUz}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Toggle checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Faol (mijozlarga ko'rinadi)" />
            {isNew && <p className="text-sm text-muted">Standart grafik: dushanba–shanba 09:00–19:00, 13:00–14:00 tushlik. Keyin «Grafik»da o'zgartirasiz.</p>}
            <Button className="w-full" loading={busy} disabled={!f.name} onClick={saveMain}>Saqlash</Button>

            {!isNew && (
              <section className="rounded-xl border border-line p-3">
                <h3 className="text-sm font-semibold">Telegram'ga ulash</h3>
                <p className="mt-1 text-sm text-muted">
                  {staff.linked ? `Ulangan: ${staff.linkedName || 'Telegram akkaunt'}. Usta yangi bronlar va kunlik ro'yxatni botda oladi.` : "Taklif havolasini ustaga yuboring: u bosgach, uning Telegram'i shu profilga bog'lanadi va bronlar haqida xabar oladi."}
                </p>
                {invite && (
                  <div className="mt-2 flex gap-2">
                    <Input readOnly value={invite} onFocus={(e) => e.target.select()} />
                    <Button kind="secondary" onClick={() => navigator.clipboard?.writeText(invite).then(() => setOk('Nusxa olindi'))}>Nusxa</Button>
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button kind="secondary" size="sm" loading={busy} onClick={() => run(async () => setInvite((await api(`/admin/b/${bid}/staff/${staff.id}/invite`, { method: 'POST', body: {} })).link))}>
                    {staff.linked ? 'Yangi taklif havolasi' : 'Taklif havolasi'}
                  </Button>
                  {staff.linked && <Button kind="ghost" size="sm" onClick={() => run(async () => { await api(`/admin/b/${bid}/staff/${staff.id}/unlink`, { method: 'POST', body: {} }); onSaved(); })}>Uzish</Button>}
                </div>
              </section>
            )}
            {!isNew && (
              <Button kind="danger" className="w-full" onClick={() => window.confirm(`${staff.name} o'chirilsinmi?`) && run(async () => { await api(`/admin/b/${bid}/staff/${staff.id}`, { method: 'DELETE' }); onSaved(); onClose(); })}>
                Xodimni o'chirish
              </Button>
            )}
          </>
        )}

        {tab === 'hours' && (
          <>
            <p className="text-sm text-muted">Vaqtlar 15 daqiqalik qadamda. O'chirilgan kun — dam olish kuni.</p>
            <div className="divide-y divide-line rounded-xl border border-line">
              {hours.map((h, i) => (
                <div key={h.day} className="p-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <Toggle checked={h.on} onChange={(v) => setH(i, { on: v })} label={DAYS[i]} />
                    {h.on ? (
                      <div className="flex items-center gap-1">
                        <TimeSelect value={h.from} onChange={(v) => setH(i, { from: v })} aria-label={`${DAYS[i]} boshlanishi`} />
                        <span className="text-muted">–</span>
                        <TimeSelect value={h.to} onChange={(v) => setH(i, { to: v })} aria-label={`${DAYS[i]} tugashi`} />
                      </div>
                    ) : (
                      <span className="text-sm text-muted">Dam olish</span>
                    )}
                  </div>
                  {h.on && (
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <label className="flex min-h-[44px] items-center gap-2 pl-14 text-sm text-muted">
                        <input type="checkbox" className="h-4 w-4 accent-[#12355B]" checked={h.brk} onChange={(e) => setH(i, { brk: e.target.checked })} /> Tanaffus
                      </label>
                      {h.brk && (
                        <div className="flex items-center gap-1">
                          <TimeSelect value={h.bFrom} onChange={(v) => setH(i, { bFrom: v })} aria-label={`${DAYS[i]} tanaffus boshlanishi`} />
                          <span className="text-muted">–</span>
                          <TimeSelect value={h.bTo} onChange={(v) => setH(i, { bTo: v })} aria-label={`${DAYS[i]} tanaffus tugashi`} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Button kind="secondary" onClick={() => setHours(hours.map((h) => ({ ...h, ...(hours.find((x) => x.on) || {}), day: h.day, on: h.on })))}>Barcha kunlarga birinchisini qo'llash</Button>
              <Button className="flex-1" loading={busy} onClick={saveHours}>Saqlash</Button>
            </div>
          </>
        )}

        {tab === 'off' && <TimeOff list={timeOff} busy={busy} onSave={saveTimeOff} />}
      </div>
    </Sheet>
  );
}

function TimeOff({ list, busy, onSave }) {
  const [f, setF] = useState({ from: '', to: '', note: '' });
  return (
    <>
      <p className="text-sm text-muted">Ta'til, kasallik yoki dam olish kunlari: bu kunlarda mijozlarga bo'sh vaqt ko'rsatilmaydi.</p>
      {!list.length && <Empty>Dam olish kunlari yo'q.</Empty>}
      <ul className="space-y-2">
        {list.map((x) => (
          <li key={x.id || `${x.from}${x.to}`} className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
            <span className="flex-1">{x.from === x.to ? x.from : `${x.from} — ${x.to}`}{x.note && <span className="text-muted"> · {x.note}</span>}</span>
            <Button kind="ghost" size="sm" onClick={() => onSave(list.filter((y) => y !== x))}>✕</Button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Dan"><Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: f.to || e.target.value })} /></Field>
        <Field label="Gacha"><Input type="date" value={f.to} min={f.from} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
      </div>
      <Field label="Izoh"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ta'til" /></Field>
      <Button className="w-full" loading={busy} disabled={!f.from || !f.to} onClick={() => { onSave([...list, f]); setF({ from: '', to: '', note: '' }); }}>Qo'shish</Button>
    </>
  );
}
