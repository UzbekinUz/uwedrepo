import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, qs } from '../lib/api.js';
import { addDays, dateKey, dayLabel, minutesOf, timeOf, toIso } from '../lib/format.js';
import { Button, cx, Loading } from '../ui.jsx';
import { PageHeader, useBiz } from './Panel.jsx';
import { BookingSheet, NewBookingSheet } from './BookingSheets.jsx';

const PPM = 1.2; // piksel / daqiqa (1 soat = 72px)
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const dow = (key) => new Date(`${key}T00:00:00Z`).getUTCDay() || 7;
const ACTIVE = ['confirmed', 'arrived', 'no_show'];

/** "Bugun": xodimlar ustunlarida vaqt chizig'i va "+ Bron" tugmasi */
export default function Today() {
  const { bid, manager, setup, myStaff, role } = useBiz();
  const [date, setDate] = useState(dateKey());
  const [staff, setStaff] = useState(null);
  const [bookings, setBookings] = useState(null);
  const [stats, setStats] = useState(null);
  const [open, setOpen] = useState(null);
  const [create, setCreate] = useState(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(() => {
    api(`/admin/b/${bid}/bookings${qs({ from: date, to: date })}`).then((r) => setBookings(r.bookings));
    if (manager) api(`/admin/b/${bid}/stats`).then(setStats).catch(() => {});
  }, [bid, date, manager]);
  useEffect(() => {
    api(`/admin/b/${bid}/staff`).then((r) => setStaff(r.staff.filter((s) => s.isActive && (role !== 'staff' || myStaff.includes(s.id)))));
  }, [bid, role, myStaff]);
  useEffect(() => {
    setBookings(null);
    load();
  }, [load]);
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      load();
    }, 60e3);
    return () => clearInterval(id);
  }, [load]);

  const incomplete = manager && (!setup.services || !setup.staff || !setup.staffWithHours);
  const isToday = date === dateKey();
  const visible = (bookings || []).filter((b) => ACTIVE.includes(b.status));
  const cancelled = (bookings || []).length - visible.length;

  // Ko'rsatiladigan soatlar: shu kun ishlaydigan ustalarning eng erta boshlanishi va eng kech tugashi
  const range = useMemo(() => {
    let from = 24 * 60;
    let to = 0;
    for (const s of staff || []) {
      const h = s.workingHours.find((x) => x.day === dow(date));
      if (h) {
        from = Math.min(from, toMin(h.from));
        to = Math.max(to, toMin(h.to));
      }
    }
    for (const b of visible) {
      from = Math.min(from, minutesOf(b.startsAt));
      to = Math.max(to, minutesOf(b.endsAt) || 24 * 60);
    }
    if (from >= to) return [9 * 60, 21 * 60];
    return [Math.floor(from / 60) * 60, Math.ceil(to / 60) * 60];
  }, [staff, visible, date]);

  return (
    <>
      <PageHeader title={isToday ? 'Bugun' : dayLabel(date)}>
        {manager && <Button size="sm" onClick={() => setCreate({ date })}>+ Bron</Button>}
      </PageHeader>
      <div className="px-4 py-3">
        {incomplete && <SetupChecklist setup={setup} base={`/panel/b/${bid}`} />}

        {stats && (
          <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
            {[
              ['Bugun', stats.today],
              ['Shu oy', stats.month],
              ['Mijozlar (oy)', stats.uniqueClients],
              ['Bekor qilingan', stats.cancelled],
              ['Kelmagan', stats.noShow],
            ].map(([k, v]) => (
              <div key={k} className="min-w-[104px] shrink-0 rounded-xl bg-surface px-3 py-2">
                <p className="text-xs text-muted">{k}</p>
                <p className="text-xl font-semibold tabular">{v}</p>
              </div>
            ))}
          </div>
        )}

        <div className="mb-3 flex flex-wrap items-center gap-1">
          <Button kind="secondary" size="sm" aria-label="Oldingi kun" onClick={() => setDate(addDays(date, -1))}>‹</Button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="min-h-[36px] w-[136px] rounded-lg border border-line bg-white px-2 text-sm tabular" aria-label="Sana" />
          <Button kind="secondary" size="sm" aria-label="Keyingi kun" onClick={() => setDate(addDays(date, 1))}>›</Button>
          {!isToday && <Button kind="ghost" size="sm" onClick={() => setDate(dateKey())}>Bugun</Button>}
          <span className="ml-auto whitespace-nowrap text-sm text-muted tabular">
            {visible.length} ta bron{cancelled > 0 && `, ${cancelled} bekor`}
          </span>
        </div>

        {!staff || !bookings ? (
          <Loading />
        ) : !staff.length ? (
          <p className="py-10 text-center text-sm text-muted">Xodimlar yo'q. {manager && <Link className="text-navy underline" to={`/panel/b/${bid}/catalog/staff`}>Xodim qo'shing</Link>}</p>
        ) : (
          <Timeline
            date={date}
            range={range}
            staff={staff}
            bookings={visible}
            now={isToday ? now : null}
            onOpen={setOpen}
            onEmpty={manager ? (staffId, min) => setCreate({ date, staff: staffId, start: toIso(date, `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`) }) : null}
          />
        )}
      </div>
      <BookingSheet
        booking={open}
        onClose={() => setOpen(null)}
        onChanged={(b) => {
          setOpen(b);
          load();
        }}
      />
      <NewBookingSheet
        open={!!create}
        preset={create}
        onClose={() => setCreate(null)}
        onCreated={() => {
          setCreate(null);
          load();
        }}
      />
    </>
  );
}

function Timeline({ date, range, staff, bookings, now, onOpen, onEmpty }) {
  const [from, to] = range;
  const height = (to - from) * PPM;
  const hours = [];
  for (let m = from; m <= to; m += 60) hours.push(m);
  const nowMin = now ? minutesOf(now) : null;

  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <div className="flex w-full min-w-max">
        {/* vaqt ustuni */}
        <div className="sticky left-0 z-20 w-12 shrink-0 border-r border-line bg-white">
          <div className="h-11 border-b border-line" />
          <div className="relative" style={{ height }}>
            {hours.map((m) => (
              <span key={m} className="absolute right-1.5 -translate-y-1/2 text-[11px] text-muted tabular" style={{ top: (m - from) * PPM }}>
                {m < to && `${String(m / 60).padStart(2, '0')}:00`}
              </span>
            ))}
          </div>
        </div>
        {staff.map((s) => {
          const h = s.workingHours.find((x) => x.day === dow(date));
          const off = s.timeOff.some((t) => t.from <= date && date <= t.to);
          const list = bookings.filter((b) => b.staff?.id === s.id);
          return (
            <div key={s.id} className="min-w-[150px] flex-1 basis-0 border-r border-line last:border-r-0 sm:min-w-[180px]">
              <div className="flex h-11 items-center gap-2 border-b border-line px-2">
                <span className="truncate text-sm font-semibold">{s.name}</span>
                <span className="ml-auto text-xs text-muted tabular">{list.length}</span>
              </div>
              <div
                className={cx('relative', onEmpty && 'cursor-copy')}
                style={{ height }}
                onClick={(e) => {
                  if (!onEmpty || e.target !== e.currentTarget) return;
                  const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                  const min = from + Math.floor(y / PPM / 15) * 15;
                  onEmpty(s.id, min);
                }}
              >
                {hours.map((m) => <div key={m} className="pointer-events-none absolute inset-x-0 border-t border-line/70" style={{ top: (m - from) * PPM }} />)}
                {/* ish vaqtidan tashqari va tanaffus — kulrang */}
                {(!h || off) && <div className="pointer-events-none absolute inset-0 bg-slate-100/80" />}
                {h && !off && (
                  <>
                    <div className="pointer-events-none absolute inset-x-0 top-0 bg-slate-100/80" style={{ height: Math.max(0, (toMin(h.from) - from) * PPM) }} />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-100/80" style={{ height: Math.max(0, (to - toMin(h.to)) * PPM) }} />
                    {h.breaks.map((br) => (
                      <div key={br.from} className="pointer-events-none absolute inset-x-0 bg-[repeating-linear-gradient(135deg,#f1f5f9_0,#f1f5f9_6px,#e2e8f0_6px,#e2e8f0_7px)]" style={{ top: (toMin(br.from) - from) * PPM, height: (toMin(br.to) - toMin(br.from)) * PPM }} />
                    ))}
                  </>
                )}
                {off && <span className="pointer-events-none absolute inset-x-0 top-3 text-center text-xs text-muted">Dam olish</span>}
                {list.map((b) => {
                  const top = (minutesOf(b.startsAt) - from) * PPM;
                  const hgt = Math.max(30, (new Date(b.endsAt) - new Date(b.startsAt)) / 60e3 * PPM - 2);
                  const tone = { confirmed: 'border-navy bg-navy-50', arrived: 'border-ok bg-ok-50', no_show: 'border-amber-500 bg-amber-50' }[b.status];
                  return (
                    <button
                      key={b.id}
                      onClick={() => onOpen(b)}
                      className={cx('absolute inset-x-1 overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left text-xs shadow-sm hover:brightness-95', tone)}
                      style={{ top: top + 1, height: hgt }}
                    >
                      <span className="block font-semibold tabular text-ink">
                        {timeOf(b.startsAt)} {b.status === 'arrived' && '✓'}{b.status === 'no_show' && '✕'}
                      </span>
                      <span className="block truncate text-ink">{b.client?.name || b.client?.phone}</span>
                      {hgt > 50 && <span className="block truncate text-muted">{b.serviceName?.uz}</span>}
                    </button>
                  );
                })}
                {nowMin != null && nowMin >= from && nowMin <= to && (
                  <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-danger" style={{ top: (nowMin - from) * PPM }} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SetupChecklist({ setup, base }) {
  const steps = [
    ['Xizmatlar', 'Nomi, davomiyligi va narxi', setup.services > 0, `${base}/catalog`],
    ['Xodimlar', 'Ustalar va ular bajaradigan xizmatlar', setup.staff > 0, `${base}/catalog/staff`],
    ['Ish grafigi', 'Hafta kunlari, soatlar, tanaffuslar', setup.staffWithHours > 0, `${base}/catalog/staff`],
  ];
  return (
    <section className="mb-4 rounded-2xl border border-navy/20 bg-navy-50 p-4">
      <h2 className="font-semibold text-navy">3 qadamda sozlang</h2>
      <ol className="mt-3 space-y-2">
        {steps.map(([t, d, done, to], i) => (
          <li key={t}>
            <Link to={to} className="flex min-h-[48px] items-center gap-3 rounded-xl bg-white px-3">
              <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold', done ? 'bg-ok text-white' : 'bg-navy-50 text-navy')}>{done ? '✓' : i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{t}</span>
                <span className="block truncate text-xs text-muted">{d}</span>
              </span>
              <span className="text-muted" aria-hidden>›</span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted">Tayyor bo'lgach, «Sozlamalar»dagi havola va QR-kodni Instagram bio, 2GIS va eshikka joylashtiring.</p>
    </section>
  );
}
