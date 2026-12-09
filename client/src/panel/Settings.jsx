import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { api } from '../lib/api.js';
import { Alert, Badge, Button, Field, Input, Select, Toggle } from '../ui.jsx';
import { CATEGORIES, PageHeader, useBiz, useSession } from './Panel.jsx';

export default function Settings() {
  const { business, role } = useBiz();
  const { logout } = useSession();
  return (
    <>
      <PageHeader title="Sozlamalar" />
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-4">
        <LinkCard link={business.link} slug={business.slug} />
        <Profile />
        <Rules />
        <Members />
        <section className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button kind="secondary" onClick={logout}>Chiqish</Button>
          {role === 'owner' && <DeleteBusiness />}
        </section>
      </div>
    </>
  );
}

function Card({ title, hint, children }) {
  return (
    <section className="rounded-2xl border border-line p-4">
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** Mijozlar uchun havola va QR-kod: Instagram bio, 2GIS va eshikka */
function LinkCard({ link, slug }) {
  const [svg, setSvg] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    QRCode.toString(link, { type: 'svg', margin: 1, color: { dark: '#12355B', light: '#FFFFFF' } }).then(setSvg);
  }, [link]);
  const download = () => {
    QRCode.toDataURL(link, { width: 1024, margin: 2, color: { dark: '#12355B', light: '#FFFFFF' } }).then((url) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = `navbatuz-${slug}.png`;
      a.click();
    });
  };
  return (
    <Card title="Bron havolasi" hint="Instagram bio, 2GIS kartochkasi va eshikdagi QR-kod uchun. Mijoz bosadi va botda bir daqiqada yoziladi.">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="h-36 w-36 shrink-0 rounded-xl border border-line p-1" dangerouslySetInnerHTML={{ __html: svg }} aria-label="QR-kod" role="img" />
        <div className="min-w-0 flex-1 space-y-2">
          <Input readOnly value={link} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2">
            <Button kind="secondary" size="sm" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))}>{copied ? 'Nusxa olindi ✓' : 'Nusxa olish'}</Button>
            <Button kind="secondary" size="sm" onClick={download}>QR yuklab olish</Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function useSaver() {
  const { bid, reload } = useBiz();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const save = async (body) => {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/admin/b/${bid}`, { method: 'PATCH', body });
      await reload();
      setMsg(['ok', 'Saqlandi']);
    } catch (e) {
      setMsg(['error', e.message]);
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, save };
}

function Profile() {
  const { business } = useBiz();
  const [f, setF] = useState({ name: business.name, category: business.category, address: business.address, landmark: business.landmark, phone: business.phone, logoUrl: business.logoUrl, slug: business.slug });
  const { busy, msg, save } = useSaver();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Card title="Biznes profili">
      {msg && <Alert kind={msg[0]}>{msg[1]}</Alert>}
      <Field label="Nomi"><Input value={f.name} onChange={set('name')} /></Field>
      <Field label="Turi">
        <Select value={f.category} onChange={set('category')}>
          {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label="Manzil"><Input value={f.address} onChange={set('address')} /></Field>
      <Field label="Mo'ljal"><Input value={f.landmark} onChange={set('landmark')} placeholder="Metro yonida" /></Field>
      <Field label="Telefon" hint="Bekor qilish muddati o'tgan mijozga ko'rsatiladi"><Input type="tel" value={f.phone} onChange={set('phone')} /></Field>
      <Field label="Logotip havolasi (https)"><Input value={f.logoUrl} onChange={set('logoUrl')} placeholder="https://…" /></Field>
      <Field label="Havola nomi (slug)" hint="t.me/…?start= dan keyingi qism. O'zgartirsangiz, eski havola ishlamay qoladi.">
        <Input value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} />
      </Field>
      <Button loading={busy} onClick={() => save(f)}>Saqlash</Button>
    </Card>
  );
}

function Rules() {
  const { business } = useBiz();
  const [s, setS] = useState(business.settings);
  const { busy, msg, save } = useSaver();
  const num = (k) => (e) => setS({ ...s, [k]: Number(e.target.value) });
  return (
    <Card title="Bron qoidalari">
      {msg && <Alert kind={msg[0]}>{msg[1]}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Slot qadami">
          <Select value={s.slotStepMin} onChange={num('slotStepMin')}>
            <option value={15}>15 daqiqa</option>
            <option value={30}>30 daqiqa</option>
          </Select>
        </Field>
        <Field label="Bekor qilish / ko'chirish muddati" hint="Bron boshlanishiga shuncha qolguncha">
          <Select value={s.cancelHours} onChange={num('cancelHours')}>
            {[0, 1, 2, 3, 4, 6, 12, 24].map((h) => <option key={h} value={h}>{h ? `${h} soat` : 'Istalgan vaqtda'}</option>)}
          </Select>
        </Field>
        <Field label="Eng yaqin bron" hint="Hozirdan kamida shuncha keyin">
          <Select value={s.minLeadMin} onChange={num('minLeadMin')}>
            {[0, 15, 30, 60, 120, 180, 360, 720, 1440].map((m) => <option key={m} value={m}>{m === 0 ? 'Darhol' : m < 60 ? `${m} daqiqa` : `${m / 60} soat`}</option>)}
          </Select>
        </Field>
        <Field label="Oldinga necha kun">
          <Select value={s.maxDaysAhead} onChange={num('maxDaysAhead')}>
            {[7, 14, 21, 30, 45, 60].map((d) => <option key={d} value={d}>{d} kun</option>)}
          </Select>
        </Field>
      </div>
      <Toggle checked={s.remind24h} onChange={(v) => setS({ ...s, remind24h: v })} label="24 soat oldin ham eslatma (1 soat oldingisi har doim)" />
      <Button loading={busy} onClick={() => save({ settings: { slotStepMin: s.slotStepMin, cancelHours: s.cancelHours, minLeadMin: s.minLeadMin, maxDaysAhead: s.maxDaysAhead, remind24h: s.remind24h } })}>Saqlash</Button>
    </Card>
  );
}

function Members() {
  const { bid, role } = useBiz();
  const [list, setList] = useState(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const load = () => api(`/admin/b/${bid}/members`).then((r) => setList(r.members)).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bid]);
  const ROLE = { owner: ['Ega', 'navy'], admin: ['Administrator', 'ok'], staff: ['Usta', 'muted'] };
  return (
    <Card title="Jamoa" hint="Administrator ega bilan bir xil ishlaydi, faqat adminlarni boshqara olmaydi va biznesni o'chira olmaydi.">
      {error && <Alert>{error}</Alert>}
      <ul className="divide-y divide-line rounded-xl border border-line">
        {(list || []).map((m) => (
          <li key={m.id} className="flex min-h-[52px] items-center gap-3 px-3">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}{m.me && <span className="text-muted"> (siz)</span>}</span>
            <Badge kind={ROLE[m.role][1]}>{ROLE[m.role][0]}</Badge>
            {role === 'owner' && m.role === 'admin' && (
              <Button kind="ghost" size="sm" onClick={async () => { if (window.confirm(`${m.name} adminlikdan olinsinmi?`)) { await api(`/admin/b/${bid}/members/${m.id}`, { method: 'DELETE' }); load(); } }}>
                Olib tashlash
              </Button>
            )}
          </li>
        ))}
      </ul>
      {role === 'owner' && (
        <div className="space-y-2">
          <Button kind="secondary" size="sm" onClick={async () => setLink((await api(`/admin/b/${bid}/members/invite`, { method: 'POST', body: {} })).link)}>+ Administrator taklif qilish</Button>
          {link && (
            <>
              <Input readOnly value={link} onFocus={(e) => e.target.select()} />
              <p className="text-xs text-muted">Havolani administratorga yuboring. U botda bosgach, panelga Telegram orqali kira oladi. Havola 7 kun amal qiladi va bir martalik.</p>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function DeleteBusiness() {
  const { bid, business } = useBiz();
  const { reload } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  if (!open) return <Button kind="danger" onClick={() => setOpen(true)}>Biznesni o'chirish</Button>;
  return (
    <div className="w-full space-y-3 rounded-xl border border-danger/40 p-3">
      <p className="text-sm">Kelgusi barcha bronlar bekor qilinadi va mijozlarga xabar boradi. Tasdiqlash uchun <b>{business.slug}</b> deb yozing.</p>
      {error && <Alert>{error}</Alert>}
      <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <div className="flex gap-2">
        <Button kind="danger" disabled={confirm !== business.slug} onClick={async () => {
          try {
            await api(`/admin/b/${bid}`, { method: 'DELETE', body: { confirm } });
            await reload();
            navigate('/panel');
          } catch (e) {
            setError(e.message);
          }
        }}>O'chirish</Button>
        <Button kind="secondary" onClick={() => setOpen(false)}>Bekor</Button>
      </div>
    </div>
  );
}
