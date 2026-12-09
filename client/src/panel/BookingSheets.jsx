import { useEffect, useState } from 'react';
import { api, qs } from '../lib/api.js';
import { addDays, dateKey, dateTimeLabel, money, timeOf, toIso } from '../lib/format.js';
import { Alert, Badge, Button, cx, Field, Input, Select, Sheet, Spinner, TimeSelect } from '../ui.jsx';
import { useBiz } from './Panel.jsx';

export const STATUS = {
  confirmed: ['Tasdiqlangan', 'navy'],
  arrived: ['Keldi', 'ok'],
  no_show: ['Kelmadi', 'warn'],
  cancelled_client: ['Mijoz bekor qildi', 'danger'],
  cancelled_business: ['Biznes bekor qildi', 'danger'],
};
export const StatusBadge = ({ s }) => <Badge kind={STATUS[s]?.[1]}>{STATUS[s]?.[0] || s}</Badge>;

/** Admin uchun bo'sh vaqtlar (ish soatlari bo'yicha) + istalgan vaqtni qo'lda kiritish */
export function AdminSlotPicker({ service, staff, date, exclude, value, onChange }) {
  const { bid } = useBiz();
  const [slots, setSlots] = useState(null);
  const [custom, setCustom] = useState('');
  useEffect(() => {
    if (!service || !date) return;
    setSlots(null);
    api(`/admin/b/${bid}/slots${qs({ service, staff, date, exclude })}`)
      .then((r) => setSlots(r.slots))
      .catch(() => setSlots([]));
  }, [bid, service, staff, date, exclude]);
  if (!service) return <p className="text-sm text-muted">Avval xizmatni tanlang</p>;
  return (
    <div>
      {!slots && <Spinner small />}
      {slots && !slots.length && <p className="text-sm text-muted">Ish soatlarida bo'sh vaqt yo'q.</p>}
      {slots && slots.length > 0 && (
        <div className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-5">
          {slots.map((s) => (
            <button
              type="button"
              key={s.start}
              onClick={() => { setCustom(''); onChange(s.start); }}
              className={cx('min-h-[40px] rounded-lg border text-sm font-medium tabular', value === s.start ? 'border-ok bg-ok text-white' : 'border-ok/40 text-ok hover:bg-ok-50')}
            >
              {s.time}
            </button>
          ))}
        </div>
      )}
      {staff !== 'any' && (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-sm text-muted">yoki boshqa vaqt:</span>
          <TimeSelect
            placeholder="—"
            value={custom}
            onChange={(v) => {
              setCustom(v);
              if (v) onChange(toIso(date, v));
            }}
            aria-label="Boshqa vaqt"
          />
        </div>
      )}
    </div>
  );
}

/** Bron tafsilotlari va amallar: Keldi / Kelmadi, ko'chirish, bekor qilish */
export function BookingSheet({ booking, onClose, onChanged }) {
  const { bid, manager } = useBiz();
  const [mode, setMode] = useState(null); // move | cancel
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [move, setMove] = useState({ date: '', staff: '', start: null });
  const [staffList, setStaffList] = useState([]);

  useEffect(() => {
    if (!booking) return;
    setMode(null);
    setError('');
    setReason('');
    setMove({ date: dateKey(booking.startsAt), staff: booking.staff?.id, start: null });
  }, [booking]);
  useEffect(() => {
    if (mode === 'move' && !staffList.length) api(`/admin/b/${bid}/staff`).then((r) => setStaffList(r.staff));
  }, [mode, bid, staffList.length]);

  if (!booking) return null;
  const b = booking;
  const act = async (body) => {
    setBusy(true);
    setError('');
    try {
      const r = await api(`/admin/b/${bid}/bookings/${b.id}`, { method: 'PATCH', body });
      onChanged(r.booking);
    } catch (e) {
      setError(e.data?.code === 'slot_taken' ? "Bu vaqt band. Boshqa vaqtni tanlang." : e.message);
    } finally {
      setBusy(false);
    }
  };
  const started = new Date(b.startsAt).getTime() - Date.now() <= 3600e3;
  const active = ['confirmed', 'arrived', 'no_show'].includes(b.status);

  return (
    <Sheet open onClose={onClose} title="Bron">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">{b.client?.name || 'Mijoz'}</p>
            {b.client?.phone && <a href={`tel:${b.client.phone}`} className="text-navy underline">{b.client.phone}</a>}
            <div className="mt-1 flex flex-wrap gap-1">
              {b.client?.noShowCount >= 2 && <Badge kind="warn">⚠ {b.client.noShowCount} marta kelmagan</Badge>}
              {b.client?.onlineBlocked && <Badge kind="danger">Onlayn bron cheklangan</Badge>}
              {b.clientConfirmed && <Badge kind="ok">«Kelaman» bosgan</Badge>}
            </div>
          </div>
          <StatusBadge s={b.status} />
        </div>
        <dl className="divide-y divide-line rounded-xl bg-surface px-3 text-sm">
          {[
            ['Xizmat', b.serviceName?.uz],
            ['Usta', b.staff?.name],
            ['Vaqt', `${dateTimeLabel(b.startsAt)}–${timeOf(b.endsAt)}`],
            ['Narx', money(b.price)],
            ['Manba', b.source === 'bot' ? 'Mijoz botda' : "Admin qo'lda"],
            ...(b.cancelReason ? [['Sabab', b.cancelReason]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-2.5">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {error && <Alert>{error}</Alert>}

        {manager && active && !mode && (
          <div className="space-y-2">
            {started && (
              <div className="grid grid-cols-2 gap-2">
                <Button kind={b.status === 'arrived' ? 'ok' : 'secondary'} loading={busy} onClick={() => act({ action: b.status === 'arrived' ? 'confirmed' : 'arrived' })}>
                  ✓ Keldi
                </Button>
                <Button kind={b.status === 'no_show' ? 'danger' : 'secondary'} loading={busy} onClick={() => act({ action: b.status === 'no_show' ? 'confirmed' : 'no_show' })}>
                  ✕ Kelmadi
                </Button>
              </div>
            )}
            {b.status === 'confirmed' && (
              <div className="grid grid-cols-2 gap-2">
                <Button kind="secondary" onClick={() => setMode('move')}>Ko'chirish</Button>
                <Button kind="danger" onClick={() => setMode('cancel')}>Bekor qilish</Button>
              </div>
            )}
          </div>
        )}

        {mode === 'cancel' && (
          <div className="space-y-3 rounded-xl border border-danger/30 p-3">
            <Field label="Sabab (mijozga yuboriladi)">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Usta kasal bo'lib qoldi" maxLength={200} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button kind="danger" loading={busy} onClick={() => act({ action: 'cancel', reason })}>Bekor qilish</Button>
              <Button kind="secondary" onClick={() => setMode(null)}>Orqaga</Button>
            </div>
          </div>
        )}

        {mode === 'move' && (
          <div className="space-y-3 rounded-xl border border-line p-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Sana">
                <Input type="date" value={move.date} min={dateKey()} max={addDays(dateKey(), 90)} onChange={(e) => setMove({ ...move, date: e.target.value, start: null })} />
              </Field>
              <Field label="Usta">
                <Select value={move.staff} onChange={(e) => setMove({ ...move, staff: e.target.value, start: null })}>
                  {staffList.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
            </div>
            <AdminSlotPicker service={b.service} staff={move.staff} date={move.date} exclude={b.id} value={move.start} onChange={(start) => setMove({ ...move, start })} />
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={!move.start} loading={busy} onClick={() => act({ action: 'reschedule', startsAt: move.start, staff: move.staff })}>
                Saqlash{move.start ? ` · ${timeOf(move.start)}` : ''}
              </Button>
              <Button kind="secondary" onClick={() => setMode(null)}>Orqaga</Button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Qo'lda bron: telefon orqali kelgan mijozni admin yozib qo'yadi (maqsad: 10 soniyadan oshmasin) */
export function NewBookingSheet({ open, onClose, onCreated, preset }) {
  const { bid } = useBiz();
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [f, setF] = useState({ phone: '+998 ', name: '', clientId: '', service: '', staff: 'any', date: dateKey(), start: null });
  const [found, setFound] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    Promise.all([api(`/admin/b/${bid}/services`), api(`/admin/b/${bid}/staff`)]).then(([s, st]) => {
      const svc = s.services.filter((x) => x.isActive);
      setServices(svc);
      setStaff(st.staff.filter((x) => x.isActive));
      setF((p) => ({ ...p, phone: '+998 ', name: '', clientId: '', service: svc[0]?.id || '', staff: preset?.staff || 'any', date: preset?.date || dateKey(), start: preset?.start || null }));
    });
  }, [open, bid, preset]);

  // Telefon bo'yicha mijozni topish: bazada bo'lsa ismi o'zi chiqadi
  useEffect(() => {
    const digits = f.phone.replace(/\D/g, '');
    if (!open || digits.length < 5 || f.clientId) return setFound([]);
    const id = setTimeout(() => api(`/admin/b/${bid}/clients${qs({ q: digits.slice(-9) })}`).then((r) => setFound(r.clients.slice(0, 4))).catch(() => {}), 250);
    return () => clearTimeout(id);
  }, [f.phone, f.clientId, open, bid]);

  const staffFor = staff.filter((s) => !f.service || s.services.includes(f.service));
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const client = f.clientId ? { id: f.clientId } : { phone: f.phone, name: f.name };
      const r = await api(`/admin/b/${bid}/bookings`, { method: 'POST', body: { service: f.service, staff: f.staff, startsAt: f.start, client } });
      onCreated(r.booking);
    } catch (e) {
      setError(e.data?.code === 'slot_taken' ? "Bu vaqt band. Boshqa vaqtni tanlang." : e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Yangi bron"
      footer={<Button className="w-full" size="lg" loading={busy} disabled={!f.service || !f.start || f.phone.replace(/\D/g, '').length < 9} onClick={submit}>Saqlash{f.start ? ` · ${timeOf(f.start)}` : ''}</Button>}
    >
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Field label="Mijoz telefoni">
          <Input type="tel" autoFocus value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value, clientId: '' })} />
        </Field>
        {found.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {found.map((c) => (
              <button key={c.id} type="button" onClick={() => setF({ ...f, phone: c.phone, name: c.name, clientId: c.id })} className="min-h-[36px] rounded-full bg-navy-50 px-3 text-sm text-navy">
                {c.name || '—'} · {c.phone}
              </button>
            ))}
          </div>
        )}
        <Field label="Ismi">
          <Input value={f.name} disabled={!!f.clientId} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ixtiyoriy" />
        </Field>
        <Field label="Xizmat">
          <Select value={f.service} onChange={(e) => setF({ ...f, service: e.target.value, start: null })}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.nameUz} · {s.durationMin} daq · {money(s.price)}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Usta">
            <Select value={f.staff} onChange={(e) => setF({ ...f, staff: e.target.value, start: null })}>
              <option value="any">Farqi yo'q</option>
              {staffFor.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Sana">
            <Input type="date" value={f.date} min={dateKey()} onChange={(e) => setF({ ...f, date: e.target.value, start: null })} />
          </Field>
        </div>
        <div>
          <span className="mb-1 block text-sm font-medium">Vaqt</span>
          <AdminSlotPicker service={f.service} staff={f.staff} date={f.date} value={f.start} onChange={(start) => setF({ ...f, start })} />
        </div>
      </div>
    </Sheet>
  );
}
