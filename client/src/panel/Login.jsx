import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { Alert, Button, cx, Field, Input } from '../ui.jsx';

/** Panelga kirish: 1) Telegram orqali kod (asosiy), 2) telefon + SMS kod (zaxira) */
export default function Login({ onDone }) {
  const [mode, setMode] = useState('telegram');
  return (
    <div className="flex min-h-[100dvh] items-start justify-center bg-surface px-4 py-10 sm:items-center">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          <div>
            <p className="font-bold text-navy">Navbatuz</p>
            <p className="text-xs text-muted">Biznes paneliga kirish</p>
          </div>
        </div>
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-surface p-1" role="tablist">
          {[['telegram', 'Telegram'], ['sms', 'SMS kod']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={cx('min-h-[40px] rounded-lg text-sm font-medium', mode === k ? 'bg-white text-navy shadow-sm' : 'text-muted')}>
              {l}
            </button>
          ))}
        </div>
        {mode === 'telegram' ? <TelegramLogin onDone={onDone} /> : <SmsLogin onDone={onDone} />}
      </div>
    </div>
  );
}

function TelegramLogin({ onDone }) {
  const [flow, setFlow] = useState(null); // { token, url }
  const [started, setStarted] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!flow || started) return undefined;
    const id = setInterval(async () => {
      const s = await api(`/auth/telegram/status/${flow.token}`).catch(() => null);
      if (s?.started) setStarted(true);
      if (s?.expired) {
        setFlow(null);
        setError('Kod eskirdi, qaytadan boshlang');
      }
    }, 2000);
    return () => clearInterval(id);
  }, [flow, started]);

  const start = async () => {
    setError('');
    setBusy(true);
    try {
      const f = await api('/auth/telegram/start', { method: 'POST', body: {} });
      setFlow(f);
      setStarted(false);
      window.open(f.url, '_blank', 'noopener');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onDone(await api('/auth/telegram/verify', { method: 'POST', body: { token: flow.token, code } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!flow) {
    return (
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <p className="text-sm text-muted">Bot sizga bir martalik 6 xonali kod yuboradi. Bepul va tez.</p>
        <Button className="w-full" size="lg" loading={busy} onClick={start}>Telegram orqali kod olish</Button>
      </div>
    );
  }
  return (
    <form className="space-y-4" onSubmit={verify}>
      {error && <Alert>{error}</Alert>}
      <ol className="space-y-1 text-sm text-muted">
        <li>1. Botda <b>Start</b> tugmasini bosing{started && <span className="ml-1 text-ok">✓</span>}</li>
        <li>2. Bot yuborgan kodni shu yerga kiriting</li>
      </ol>
      <a href={flow.url} target="_blank" rel="noreferrer" className="block text-sm font-medium text-navy underline">Botni qayta ochish</a>
      <Field label="Kod">
        <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-2xl tracking-[.4em] tabular" autoFocus />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={busy} disabled={code.length !== 6}>Kirish</Button>
    </form>
  );
}

function SmsLogin({ onDone }) {
  const [phone, setPhone] = useState('+998 ');
  const [sent, setSent] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  if (!sent) {
    return (
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => setSent((await api('/auth/otp/request', { method: 'POST', body: { phone } })).message)); }}>
        {error && <Alert>{error}</Alert>}
        <Field label="Telefon raqam" hint="Biznesga ulangan raqam"><Input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Button type="submit" className="w-full" size="lg" loading={busy}>SMS kod olish</Button>
      </form>
    );
  }
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => onDone(await api('/auth/otp/verify', { method: 'POST', body: { phone, code } }))); }}>
      <Alert kind="info">{sent}</Alert>
      {error && <Alert>{error}</Alert>}
      <Field label="SMS kod" hint="Kod 5 daqiqa amal qiladi">
        <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-2xl tracking-[.4em] tabular" autoFocus />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={busy} disabled={code.length !== 6}>Kirish</Button>
      <button type="button" className="w-full text-sm text-muted underline" onClick={() => { setSent(''); setCode(''); }}>Raqamni o'zgartirish</button>
    </form>
  );
}
