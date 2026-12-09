import { useCallback, useEffect, useState } from 'react';
import { api, qs } from '../lib/api.js';
import { addDays, dateKey, dayLabel, money, timeOf } from '../lib/format.js';
import { Button, Empty, Input, Loading, Select } from '../ui.jsx';
import { PageHeader, useBiz } from './Panel.jsx';
import { BookingSheet, NewBookingSheet, STATUS, StatusBadge } from './BookingSheets.jsx';

/** Bronlar ro'yxati: sana, xodim, holat bo'yicha filtr va qidiruv */
export default function Bookings() {
  const { bid, manager, role, myStaff } = useBiz();
  const [f, setF] = useState({ from: dateKey(), to: addDays(dateKey(), 6), staff: '', status: '', q: '' });
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [staff, setStaff] = useState([]);
  const [open, setOpen] = useState(null);
  const [create, setCreate] = useState(false);

  useEffect(() => {
    api(`/admin/b/${bid}/staff`).then((r) => setStaff(r.staff.filter((s) => role !== 'staff' || myStaff.includes(s.id))));
  }, [bid, role, myStaff]);
  useEffect(() => {
    const id = setTimeout(() => setF((p) => ({ ...p, q })), 300);
    return () => clearTimeout(id);
  }, [q]);
  const load = useCallback(() => {
    setError('');
    api(`/admin/b/${bid}/bookings${qs(f)}`).then((r) => setList(r.bookings)).catch((e) => setError(e.message));
  }, [bid, f]);
  useEffect(() => {
    setList(null);
    load();
  }, [load]);

  const byDay = new Map();
  for (const b of list || []) {
    const k = dateKey(b.startsAt);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(b);
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Bronlar">{manager && <Button size="sm" onClick={() => setCreate(true)}>+ Bron</Button>}</PageHeader>
      <div className="space-y-3 px-4 py-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Input type="date" aria-label="Boshlanish" value={f.from} onChange={set('from')} />
          <Input type="date" aria-label="Tugash" value={f.to} min={f.from} onChange={set('to')} />
          <Select aria-label="Xodim" value={f.staff} onChange={set('staff')}>
            <option value="">Hamma xodim</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Select aria-label="Holat" value={f.status} onChange={set('status')}>
            <option value="">Hamma holat</option>
            {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </Select>
          <Input type="search" className="col-span-2 sm:col-span-1" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        {!list && !error && <Loading />}
        {list && !list.length && <Empty>Bu filtr bo'yicha bronlar yo'q.</Empty>}
        {[...byDay].map(([day, items]) => (
          <section key={day}>
            <h2 className="mb-2 mt-4 text-sm font-semibold text-muted">{dayLabel(day)} · {items.length}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {items.map((b) => (
                <li key={b.id}>
                  <button onClick={() => setOpen(b)} className="flex min-h-[60px] w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface">
                    <span className="w-12 shrink-0 font-semibold tabular">{timeOf(b.startsAt)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {b.client?.name || b.client?.phone || '—'}
                        {b.client?.noShowCount >= 2 && <span className="ml-1 text-amber-600" title="2+ marta kelmagan">⚠</span>}
                      </span>
                      <span className="block truncate text-sm text-muted">{b.serviceName?.uz} · {b.staff?.name}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge s={b.status} />
                      <span className="text-xs text-muted tabular">{money(b.price)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <BookingSheet booking={open} onClose={() => setOpen(null)} onChanged={(b) => { setOpen(b); load(); }} />
      <NewBookingSheet open={create} onClose={() => setCreate(false)} onCreated={() => { setCreate(false); load(); }} />
    </>
  );
}
