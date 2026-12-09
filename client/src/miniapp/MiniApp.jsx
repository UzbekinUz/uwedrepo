import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, qs } from '../lib/api.js';
import { applyTheme, haptic, hapticErr, hapticOk, inTelegram, loadTelegram, openLink, requestContact, setBack, webApp } from '../lib/tg.js';
import { dateTimeLabel, duration, money, timeOf } from '../lib/format.js';
import { serviceName, tr } from '../lib/i18n.js';
import { Alert, Avatar, Badge, Button, cx, Loading } from '../ui.jsx';
import DateTimePicker from './DateTimePicker.jsx';

const Ctx = createContext(null);
const useApp = () => useContext(Ctx);

export default function MiniApp() {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null);
  const [lang, setLangState] = useState('uz');

  const loadMe = useCallback(async () => {
    const m = await api('/app/me');
    setMe(m);
    return m;
  }, []);

  useEffect(() => {
    document.title = 'Navbatuz';
    loadTelegram().then((w) => {
      w?.ready();
      w?.expand();
      applyTheme();
      const tgLang = w?.initDataUnsafe?.user?.language_code;
      if (tgLang === 'ru') setLangState('ru');
      loadMe()
        .then((m) => m.lang && setLangState(m.lang))
        .catch((e) => setError(e))
        .finally(() => setReady(true));
    });
  }, [loadMe]);

  const setLang = async (l) => {
    setLangState(l);
    setMe(await api('/app/me', { method: 'PATCH', body: { lang: l } }).catch(() => me));
  };

  if (!ready) return <Loading />;
  if (error) {
    const T = tr(lang);
    return (
      <Screen>
        <Alert>{error.status === 401 && !inTelegram() ? T.openInTelegram : error.message}</Alert>
      </Screen>
    );
  }
  return (
    <Ctx.Provider value={{ me, setMe, loadMe, lang, setLang, T: tr(lang) }}>
      <Routes>
        <Route path="my" element={<MyBookings />} />
        <Route path="*" element={<Book />} />
      </Routes>
    </Ctx.Provider>
  );
}

function Screen({ children, footer }) {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col">
      <div className="flex-1 px-4 pb-6 pt-4">{children}</div>
      {footer && <div className="sticky bottom-0 border-t tg-line bg-[var(--bg)] px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">{footer}</div>}
    </div>
  );
}

function Consent() {
  const { T, setMe } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <div className="rounded-2xl tg-card p-4">
      <h2 className="text-lg font-semibold">{T.consentTitle}</h2>
      <p className="mt-2 text-sm leading-relaxed tg-hint">{T.consentText}</p>
      <a href="/privacy" target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-medium text-navy underline">
        {T.privacy}
      </a>
      <Button
        className="mt-4 w-full"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setMe(await api('/app/consent', { method: 'POST', body: {} }));
          setBusy(false);
        }}
      >
        {T.agree}
      </Button>
    </div>
  );
}

function LangSwitch() {
  const { lang, setLang, T } = useApp();
  return (
    <button onClick={() => setLang(lang === 'ru' ? 'uz' : 'ru')} className="min-h-[36px] rounded-full px-3 text-sm font-medium text-navy hover:bg-navy-50 dark:hover:bg-white/10">
      {T.lang}
    </button>
  );
}

/* ================= Bron oqimi: xizmat → usta → sana va vaqt → tasdiqlash ================= */
function Book() {
  const { me, T, lang, loadMe } = useApp();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const slug = (params.get('b') || webApp()?.initDataUnsafe?.start_param || '').toLowerCase();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState('service');
  const [sel, setSel] = useState({ service: null, staff: null, start: null });
  const [conflict, setConflict] = useState(null);
  const [needPhone, setNeedPhone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!slug) return setError(T.notFound);
    api(`/public/b/${encodeURIComponent(slug)}`)
      .then((d) => {
        setData(d);
        const pre = params.get('service');
        if (pre && d.services.some((s) => s.id === pre)) pickService(d, pre);
      })
      .catch((e) => setError(e.status === 404 ? T.notFound : e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const staffFor = (d, serviceId) => d.staff.filter((s) => s.services.includes(serviceId));

  function pickService(d, id) {
    const list = staffFor(d, id);
    // Bitta usta bo'lsa, usta tanlash qadami kerak emas
    if (list.length === 1) {
      setSel({ service: id, staff: list[0].id, start: null });
      setStep('time');
    } else {
      setSel({ service: id, staff: null, start: null });
      setStep('staff');
    }
  }

  const back = useMemo(() => {
    if (done) return null;
    if (step === 'staff') return () => setStep('service');
    if (step === 'time') return () => setStep(data && staffFor(data, sel.service).length > 1 ? 'staff' : 'service');
    if (step === 'confirm') return () => setStep('time');
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, done, data, sel.service]);
  useEffect(() => setBack(back), [back]);

  if (error) return <Screen><Alert>{error}</Alert></Screen>;
  if (!data) return <Loading text={T.loading} />;
  const { business } = data;
  const service = data.services.find((s) => s.id === sel.service);
  const staff = data.staff.find((s) => s.id === sel.staff);

  async function submit(start = sel.start) {
    setBusy(true);
    setConflict(null);
    try {
      const r = await api('/app/bookings', { method: 'POST', body: { slug: business.slug, service: sel.service, staff: sel.staff, startsAt: start } });
      hapticOk();
      setDone(r.booking);
    } catch (e) {
      hapticErr();
      if (e instanceof ApiError && e.data.code === 'slot_taken') {
        setConflict(e.data.alternatives || []);
        setReloadKey((k) => k + 1);
      } else if (e instanceof ApiError && e.data.code === 'need_phone') setNeedPhone(true);
      else if (e instanceof ApiError && e.data.code === 'need_consent') await loadMe();
      else setConflict({ error: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function sharePhone() {
    setBusy(true);
    const ok = await requestContact();
    // kontakt botga keladi: server uni saqlaguncha bir necha soniya kutamiz
    for (let i = 0; ok && i < 10; i++) {
      const m = await loadMe();
      if (m.phone) {
        setNeedPhone(false);
        setBusy(false);
        return submit();
      }
      await new Promise((r) => setTimeout(r, 800));
    }
    setBusy(false);
  }

  if (done) {
    return (
      <Screen
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button kind="secondary" onClick={() => navigate('/app/my')}>{T.myBookings}</Button>
            <Button onClick={() => (webApp()?.close ? webApp().close() : navigate('/app/my'))}>{T.close}</Button>
          </div>
        }
      >
        <div className="flex flex-col items-center pt-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ok text-3xl text-white" aria-hidden>✓</div>
          <h1 className="mt-4 text-xl font-semibold">{T.booked}</h1>
          <p className="mt-1 text-sm tg-hint">{T.bookedHint}</p>
        </div>
        <Summary lang={lang} business={business} serviceLabel={serviceName(service, lang)} price={done.price} staffName={done.staff?.name} start={done.startsAt} />
      </Screen>
    );
  }

  const header = (
    <header className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        {business.logoUrl ? <Avatar url={business.logoUrl} name={business.name} size={48} /> : <Avatar name={business.name} size={48} />}
        <div>
          <h1 className="text-lg font-semibold leading-tight">{business.name}</h1>
          {business.address && <p className="text-sm tg-hint">{business.address}</p>}
        </div>
      </div>
      <LangSwitch />
    </header>
  );

  if (!me.consent) return <Screen>{header}<Consent /></Screen>;

  const stepTitle = { service: T.stepService, staff: T.stepStaff, time: T.stepTime, confirm: T.stepConfirm }[step];
  const stepNo = { service: 1, staff: 2, time: 3, confirm: 4 }[step];

  return (
    <Screen
      footer={
        step === 'time' && sel.start ? (
          <Button size="lg" className="w-full" onClick={() => setStep('confirm')}>
            {T.next} · {timeOf(sel.start)}
          </Button>
        ) : step === 'confirm' && !needPhone ? (
          <Button size="lg" kind="ok" className="w-full" loading={busy} onClick={() => submit()}>
            {T.confirm}
          </Button>
        ) : null
      }
    >
      {header}
      <div className="mb-3 flex items-center gap-2">
        {back && (
          <button onClick={back} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-navy-50 dark:hover:bg-white/10" aria-label={T.back}>
            ←
          </button>
        )}
        <h2 className="text-base font-semibold">{stepTitle}</h2>
        <span className="ml-auto text-xs tg-hint tabular">{stepNo}/4</span>
      </div>

      {step === 'service' && <ServiceList services={data.services} lang={lang} T={T} onPick={(id) => pickService(data, id)} />}

      {step === 'staff' && (
        <div className="space-y-2">
          <ChoiceRow
            onClick={() => {
              setSel((s) => ({ ...s, staff: 'any', start: null }));
              setStep('time');
            }}
            left={<span className="flex h-11 w-11 items-center justify-center rounded-full bg-ok-50 text-lg text-ok" aria-hidden>★</span>}
            title={T.anyStaff}
            subtitle={T.anyStaffHint}
          />
          {staffFor(data, sel.service).map((s) => (
            <ChoiceRow
              key={s.id}
              onClick={() => {
                setSel((x) => ({ ...x, staff: s.id, start: null }));
                setStep('time');
              }}
              left={<Avatar name={s.name} url={s.photoUrl} />}
              title={s.name}
            />
          ))}
        </div>
      )}

      {step === 'time' && (
        <>
          <p className="mb-3 text-sm tg-hint">
            {serviceName(service, lang)} · {staff?.name || T.anyStaff}
          </p>
          <DateTimePicker
            lang={lang}
            reloadKey={`${sel.service}:${sel.staff}:${reloadKey}`}
            selected={sel.start}
            loadDays={() => api(`/public/b/${business.slug}/availability${qs({ service: sel.service, staff: sel.staff })}`).then((r) => r.days)}
            loadSlots={(date) => api(`/public/b/${business.slug}/slots${qs({ service: sel.service, staff: sel.staff, date })}`).then((r) => r.slots)}
            onPick={(start) => setSel((s) => ({ ...s, start }))}
          />
        </>
      )}

      {step === 'confirm' && (
        <>
          <Summary lang={lang} business={business} serviceLabel={serviceName(service, lang)} price={service.price} staffName={staff?.name || T.anyStaff} start={sel.start} />
          {needPhone && (
            <div className="mt-4 rounded-2xl tg-card p-4">
              <p className="text-sm">{T.needPhone}</p>
              <Button className="mt-3 w-full" loading={busy} onClick={sharePhone}>
                📱 {T.sharePhone}
              </Button>
            </div>
          )}
          {conflict?.error && <div className="mt-4"><Alert>{conflict.error}</Alert></div>}
          {Array.isArray(conflict) && (
            <div className="mt-4 rounded-2xl border border-danger/30 bg-danger-50 p-4 dark:bg-transparent">
              <p className="font-semibold text-danger">{T.taken}</p>
              {conflict.length > 0 && <p className="mt-1 text-sm tg-hint">{T.takenHint}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {conflict.map((a) => (
                  <Button
                    key={a.start}
                    kind="secondary"
                    size="sm"
                    onClick={() => {
                      haptic();
                      setSel((s) => ({ ...s, start: a.start }));
                      setConflict(null);
                    }}
                  >
                    {dateTimeLabel(a.start, lang).replace(/^(\d+[- ]\S+), \S+, /, '$1, ')}
                  </Button>
                ))}
              </div>
              <Button kind="ghost" size="sm" className="mt-2 -ml-3" onClick={() => setStep('time')}>
                {T.pickOther}
              </Button>
            </div>
          )}
        </>
      )}
    </Screen>
  );
}

function ServiceList({ services, lang, T, onPick }) {
  const groups = [];
  for (const s of services) {
    const key = s.category || '';
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, items: [] }));
    g.items.push(s);
  }
  const named = groups.some((g) => g.key);
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key}>
          {named && <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide tg-hint">{g.key || T.other}</h3>}
          <div className="space-y-2">
            {g.items.map((s) => (
              <ChoiceRow key={s.id} onClick={() => onPick(s.id)} title={serviceName(s, lang)} subtitle={duration(s.durationMin, lang)} right={<span className="whitespace-nowrap font-semibold tabular">{money(s.price, lang)}</span>} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ChoiceRow({ left, title, subtitle, right, onClick }) {
  return (
    <button onClick={() => { haptic(); onClick(); }} className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl tg-card px-3 py-2.5 text-left transition hover:brightness-[.98] active:scale-[.99]">
      {left}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {subtitle && <span className="block text-sm tg-hint">{subtitle}</span>}
      </span>
      {right}
      <span className="tg-hint" aria-hidden>›</span>
    </button>
  );
}

function Summary({ lang, business, serviceLabel, price, staffName, start }) {
  const T = tr(lang);
  const rows = [
    [T.service, serviceLabel],
    [T.master, staffName],
    [T.date, dateTimeLabel(start, lang).replace(/, \d\d:\d\d$/, '')],
    [T.time, timeOf(start)],
    [T.price, money(price, lang)],
    [T.address, [business.address, business.landmark].filter(Boolean).join(', ')],
  ].filter(([, v]) => v);
  return (
    <dl className="mt-4 divide-y tg-line rounded-2xl tg-card px-4">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-3 text-[15px]">
          <dt className="tg-hint">{k}</dt>
          <dd className="text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ================= Mening bronlarim ================= */
function MyBookings() {
  const { T, lang } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('upcoming');
  const [moving, setMoving] = useState(null);
  const [toast, setToast] = useState('');

  const load = useCallback(() => api('/app/bookings').then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => setBack(moving ? () => setMoving(null) : null), [moving]);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  if (error) return <Screen><Alert>{error}</Alert></Screen>;
  if (!data) return <Loading text={T.loading} />;
  if (moving) return <Reschedule booking={moving} onDone={() => { setMoving(null); setToast(T.moved); load(); }} onBack={() => setMoving(null)} />;

  const list = data[tab];
  return (
    <Screen>
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{T.myBookings}</h1>
        <LangSwitch />
      </header>
      <div className="mb-4 grid grid-cols-2 rounded-xl tg-card p-1" role="tablist">
        {['upcoming', 'past'].map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('min-h-[40px] rounded-lg text-sm font-medium', tab === k ? 'bg-[var(--bg)] shadow-sm' : 'tg-hint')}>
            {T[k]} {k === 'upcoming' && data.upcoming.length > 0 && <span className="tabular">({data.upcoming.length})</span>}
          </button>
        ))}
      </div>
      {toast && <div className="mb-3"><Alert kind="ok">{toast}</Alert></div>}
      {!list.length && <p className="py-10 text-center text-sm tg-hint">{T.empty}</p>}
      <div className="space-y-3">
        {list.map((b) => (
          <BookingCard key={b.id} b={b} lang={lang} T={T} onChanged={(msg) => { setToast(msg); load(); }} onMove={() => setMoving(b)} onAgain={() => navigate(`/app?b=${b.business.slug}&service=${b.service}`)} />
        ))}
      </div>
    </Screen>
  );
}

function BookingCard({ b, lang, T, onChanged, onMove, onAgain }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = b.status === 'confirmed' && new Date(b.endsAt) > new Date();
  const statusKind = { confirmed: 'ok', arrived: 'navy', no_show: 'warn' }[b.status] || 'danger';
  const cancel = async () => {
    setBusy(true);
    try {
      await api(`/app/bookings/${b.id}/cancel`, { method: 'POST', body: {} });
      hapticOk();
      onChanged(T.cancelled);
    } catch (e) {
      setError(e.message);
      setAsking(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="rounded-2xl tg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{b.serviceName?.[lang] || b.serviceName?.uz}</p>
          <p className="text-sm tg-hint">{b.business?.name} · {b.staff?.name}</p>
        </div>
        <Badge kind={statusKind}>{T.status[b.status]}</Badge>
      </div>
      <p className="mt-3 text-[15px] font-medium">{dateTimeLabel(b.startsAt, lang)}</p>
      {b.business?.address && <p className="text-sm tg-hint">{b.business.address}</p>}
      {error && <div className="mt-3"><Alert>{error}</Alert></div>}
      {active && b.canChange && !asking && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button kind="secondary" size="sm" onClick={onMove}>{T.reschedule}</Button>
          <Button kind="danger" size="sm" onClick={() => setAsking(true)}>{T.cancel}</Button>
        </div>
      )}
      {asking && (
        <div className="mt-3 rounded-xl bg-[var(--bg)] p-3">
          <p className="text-sm font-medium">{T.cancelAsk}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button kind="danger" size="sm" loading={busy} onClick={cancel}>{T.yes}</Button>
            <Button kind="secondary" size="sm" onClick={() => setAsking(false)}>{T.no}</Button>
          </div>
        </div>
      )}
      {active && !b.canChange && (
        <div className="mt-3">
          <p className="text-sm tg-hint">{T.tooLate(b.cancelHours)}</p>
          {b.business?.phone && (
            <Button kind="secondary" size="sm" className="mt-2" onClick={() => openLink(`tel:${b.business.phone}`)}>
              📞 {T.call} {b.business.phone}
            </Button>
          )}
        </div>
      )}
      {!active && b.business && (
        <Button kind="ghost" size="sm" className="mt-2 -ml-3" onClick={onAgain}>{T.bookAgain} →</Button>
      )}
    </article>
  );
}

function Reschedule({ booking, onDone, onBack }) {
  const { T, lang } = useApp();
  const [start, setStart] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/app/bookings/${booking.id}/reschedule`, { method: 'POST', body: { startsAt: start } });
      hapticOk();
      onDone();
    } catch (e) {
      hapticErr();
      setError(e.data?.code === 'slot_taken' ? T.taken : e.message);
      setStart(null);
      setReloadKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen footer={start && <Button size="lg" kind="ok" className="w-full" loading={busy} onClick={save}>{T.reschedule} · {timeOf(start)}</Button>}>
      <div className="mb-3 flex items-center gap-2">
        <button onClick={onBack} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-navy-50 dark:hover:bg-white/10" aria-label={T.back}>←</button>
        <h1 className="text-base font-semibold">{T.reschedule}</h1>
      </div>
      <p className="mb-3 text-sm tg-hint">
        {booking.serviceName?.[lang] || booking.serviceName?.uz} · {booking.staff?.name} · {dateTimeLabel(booking.startsAt, lang)}
      </p>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      <DateTimePicker
        lang={lang}
        reloadKey={reloadKey}
        selected={start}
        loadDays={() => api(`/app/bookings/${booking.id}/availability`).then((r) => r.days)}
        loadSlots={(date) => api(`/app/bookings/${booking.id}/slots${qs({ date })}`).then((r) => r.slots.filter((s) => s.start !== new Date(booking.startsAt).toISOString()))}
        onPick={setStart}
      />
    </Screen>
  );
}
