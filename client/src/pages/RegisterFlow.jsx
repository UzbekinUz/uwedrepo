import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, qs } from '../api.js';
import { useApp } from '../context/App.jsx';
import { ErrorBox } from '../components/ui.jsx';
import { Icon } from '../components/Motion.jsx';
import { t } from '../lib/i18n.js';
import { daysLeft } from '../lib/format.js';
import { fmtOpens } from '../lib/opens.js';

// Ism: harflar, apostrof, tire va bo'sh joy (server ham shu qoidani tekshiradi)
const NAME_OK = /^[\p{L}'ʻʼ‘’`\- ]{2,40}$/u;
const nameOk = (v) => NAME_OK.test(v.trim());
const initialOf = (v) => (Array.from(v.trim())[0] || '').toLocaleUpperCase('uz');

/** Toshkent/Samarqand koshini: firuza geometrik naqsh (bezak) */
function Koshin({ id, size = 72 }) {
  const h = size / 2;
  const q = size * 0.21;
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <path d={`M${h} ${size * 0.08} L${size * 0.92} ${h} L${h} ${size * 0.92} L${size * 0.08} ${h} Z`} fill="none" stroke="#5EE0D2" strokeWidth="1.2" opacity="0.22" />
          <path d={`M${q} ${q} H${size - q} V${size - q} H${q} Z`} fill="none" stroke="#5EE0D2" strokeWidth="1.2" opacity="0.22" />
          <circle cx={h} cy={h} r={size * 0.08} fill="none" stroke="#5EE0D2" strokeWidth="1.2" opacity="0.3" />
          <path d={`M0 0 L${q} ${q} M${size} 0 L${size - q} ${q} M0 ${size} L${q} ${size - q} M${size} ${size} L${size - q} ${size - q}`} stroke="#5EE0D2" strokeWidth="1.2" opacity="0.16" />
        </pattern>
        <radialGradient id={`${id}-g`} cx="30%" cy="35%" r="75%">
          <stop offset="0" stopColor="#0E2627" stopOpacity="0.15" />
          <stop offset="1" stopColor="#0E2627" stopOpacity="0.85" />
        </radialGradient>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
      <rect width="100%" height="100%" fill={`url(#${id}-g)`} />
    </svg>
  );
}

/** Jonli talaba kartasi: yozilgan sari to'lib boradi, kod tasdiqlansa muhr bosiladi */
function StudentCard({ last, first, facultyName, year, verified, step, compact = false }) {
  const full = [last.trim(), first.trim()].filter(Boolean).join(' ');
  const ini = (initialOf(last) + initialOf(first)) || '?';
  const status = verified ? t('Telegram orqali tasdiqlangan') : step === 1 ? t("To'ldirilmoqda…") : t('Tasdiqlanish kutilmoqda');
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-slate-50 text-slate-900 shadow-2xl shadow-black/30 ${compact ? 'p-4' : 'flex aspect-[1.6] w-full max-w-[420px] flex-col justify-between p-6'}`}>
      <div aria-hidden="true" className={`absolute rounded-full border-brand-100 ${compact ? '-right-8 -top-8 h-24 w-24 border-[12px]' : '-right-10 -top-10 h-44 w-44 border-[18px]'}`} />
      {!compact && (
        <div className="relative flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-[0.12em] text-brand-700">{t('UWEDRepo talaba kartasi')}</span>
          <span className="text-xs text-slate-600">2026/27</span>
        </div>
      )}
      <div className="relative flex items-center gap-4">
        <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-2xl bg-brand-600 font-extrabold text-white ${compact ? 'h-12 w-12 text-lg' : 'h-16 w-16 text-2xl'}`}>{ini}</span>
        <div className="min-w-0">
          {compact && <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-brand-700">{t('Talaba kartasi')}</div>}
          <div className={`truncate font-extrabold leading-tight tracking-[-0.02em] ${compact ? 'text-lg' : 'text-2xl'} ${full ? '' : 'text-slate-400'}`}>{full || t('Familiya Ism')}</div>
          <div className="truncate text-sm text-slate-600">{facultyName ? `${facultyName} · ` : ''}{t('{n}-kurs', { n: year })}</div>
        </div>
      </div>
      {!compact && (
        <div className="relative flex items-end justify-between">
          <span className="text-xs tracking-[0.08em] text-slate-600">uwedrepo.uz</span>
          <span className={`text-xs font-bold ${verified ? 'text-brand-700' : 'text-slate-500'}`}>{status}</span>
        </div>
      )}
      {verified && (
        <div aria-label={t('Tasdiqlandi')} className={`stamp absolute flex items-center justify-center rounded-full border-4 border-brand-600 bg-slate-50/85 text-center font-extrabold tracking-[0.08em] text-brand-600 ${compact ? 'right-3 top-3 h-16 w-16 text-[9px]' : 'bottom-9 right-7 h-28 w-28 text-[13px]'}`}>
          {t('TASDIQ-')}<br />{t('LANDI')}
        </div>
      )}
    </div>
  );
}

/** Tanlangan kursda nima bor: haqiqiy sonlar (kirmasdan ochiq) */
function usePreview(faculty, year) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    if (!faculty || !year) { setData(null); return undefined; }
    api(`/preview${qs({ faculty, year })}`).then((d) => alive && setData(d)).catch(() => alive && setData(null));
    return () => { alive = false; };
  }, [faculty, year]);
  return data;
}

function previewTiles(p) {
  if (!p) return [];
  const tiles = [
    { n: p.subjects, label: t('ta fan') },
    { n: p.tutors, label: t('ta repetitor') },
    { n: p.quizzes, label: t('ta mashq testi') },
  ];
  if (p.nextExam) {
    const d = Math.max(0, daysLeft(p.nextExam.date));
    tiles.push({ n: d ? t('{n} kun', { n: d }) : t('Bugun'), label: `${t('keyingi nazoratgacha')} · ${p.nextExam.subject}` });
  } else if (p.nextQuiz) {
    tiles.push({ n: fmtOpens(p.nextQuiz.opensAt).split(',')[0], label: p.nextQuiz.title });
  }
  return tiles;
}

function Tiles({ tiles, dark }) {
  if (!tiles.length) return null;
  return (
    <div className="grid max-w-[420px] grid-cols-2 gap-2.5">
      {tiles.map((x) => (
        <div key={x.label} className={`rounded-xl p-3.5 ${dark ? 'border border-brand-300/25 bg-white/[0.07]' : 'bg-white ring-1 ring-slate-200'}`}>
          <div className={`text-2xl font-extrabold tracking-[-0.03em] ${dark ? 'text-brand-300' : 'text-brand-700'}`}>{x.n}</div>
          <div className={`line-clamp-2 text-[13px] ${dark ? 'text-[#CFE3E1]' : 'text-slate-600'}`}>{x.label}</div>
        </div>
      ))}
    </div>
  );
}

/** 6 ta alohida katak: nusxa olib qo'yilsa raqamlar o'zi tarqaladi */
function CodeCells({ value, onChange, disabled }) {
  const refs = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');
  const put = (start, str) => {
    const next = digits.slice();
    str.split('').forEach((d, k) => { if (start + k < 6) next[start + k] = d; });
    onChange(next.join(''));
    refs.current[Math.min(start + str.length, 5)]?.focus();
  };
  return (
    <div role="group" aria-label={t('6 xonali kod')} className="grid max-w-[460px] grid-cols-6 gap-2 sm:gap-2.5">
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} value={d} disabled={disabled}
          inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={6}
          aria-label={t('{n}-raqam', { n: i + 1 })}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '');
            if (v.length > 1) return put(i, v.slice(0, 6 - i)); // avtomatik to'ldirish yoki tez yozish
            const next = digits.slice(); next[i] = v; onChange(next.join(''));
            if (v && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus(); }}
          onPaste={(e) => { e.preventDefault(); put(0, (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6)); }}
          className={`h-14 w-full rounded-xl border-2 bg-white text-center text-2xl font-extrabold text-slate-900 sm:h-16 sm:text-3xl ${d ? 'border-brand-600' : 'border-slate-300'}`} />
      ))}
    </div>
  );
}

/** Uch qadamli ro'yxatdan o'tish: Kim siz? → Telegram → Kod */
export default function RegisterFlow() {
  const { meta, pref, login } = useApp();
  const nav = useNavigate();
  const { state } = useLocation();
  const [step, setStep] = useState(1);
  const [last, setLast] = useState('');
  const [first, setFirst] = useState('');
  const [middle, setMiddle] = useState('');
  const [faculty, setFaculty] = useState(pref?.faculty || '');
  const [year, setYear] = useState(Number(pref?.year) || 1);
  const [sess, setSess] = useState(null);
  const [started, setStarted] = useState(false);
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = usePreview(faculty, year);
  const tiles = previewTiles(preview);
  const facultyName = t(meta.faculties.find((f) => f.key === faculty)?.name || '');
  const step1ok = nameOk(last) && nameOk(first) && (!middle.trim() || nameOk(middle)) && faculty && year;

  const create = useCallback(async () => {
    try { setErr(''); setStarted(false); setCode(''); setSess(await api('/auth/telegram/start', { method: 'POST' })); }
    catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { if (step >= 2 && !sess) create(); }, [step, sess, create]);

  // Bot "Start" bosilganini sayt o'zi sezadi (kodning o'zi qaytarilmaydi)
  useEffect(() => {
    if (!sess || started || verified) return undefined;
    const id = setInterval(async () => {
      try {
        const s = await api(`/auth/telegram/status/${sess.token}`);
        if (s.expired) create(); else if (s.started) setStarted(true);
      } catch { /* keyingi urinish */ }
    }, 2000);
    return () => clearInterval(id);
  }, [sess, started, verified, create]);

  const verify = async (e) => {
    e?.preventDefault();
    if (code.length !== 6 || busy || !sess) return;
    setBusy(true); setErr('');
    try {
      const r = await api('/auth/telegram/verify', { method: 'POST', body: { token: sess.token, code, faculty, year, lastName: last, firstName: first, middleName: middle } });
      setVerified(true);
      // Muhr bosilganini ko'rsin, keyin saytga
      setTimeout(() => { login(r.token, r.user); nav(state?.from || '/', { replace: true }); }, 1600);
    } catch (er) {
      setErr(er.message);
      if (er.status === 410 || er.status === 429) { setSess(null); setStep(2); }
    } finally { setBusy(false); }
  };
  useEffect(() => { if (code.length === 6 && step === 3 && !verified) verify(); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const cardProps = { last, first, facultyName, year, verified, step };
  const stepNames = [t('Kim siz?'), 'Telegram', t('Kod')];
  const inputCls = 'input min-h-[48px] text-base';

  return (
    <div className="overflow-hidden rounded-3xl bg-slate-50 ring-1 ring-slate-200 lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      {/* Chap: koshin fonida jonli karta va kurs raqamlari (kompyuterda) */}
      <section className="relative hidden flex-col gap-7 overflow-hidden bg-field p-10 text-white lg:flex xl:p-12">
        <Koshin id="koshin-lg" />
        <div className="relative">
          <h2 className="text-3xl font-extrabold leading-tight tracking-[-0.03em]">{t("O'z talaba kartangizni yasang")}</h2>
          <p className="mt-2 max-w-md text-base text-[#CFE3E1]">{t("O'ng tomonda yozganingiz shu kartaga tushib boradi. Kod tasdiqlangach, karta muhrlanadi.")}</p>
        </div>
        <div className="relative"><StudentCard {...cardProps} /></div>
        {tiles.length > 0 && (
          <div className="relative">
            <div className="mb-3 text-sm text-[#CFE3E1]">{t('Sizning kursingiz uchun ichkarida:')}</div>
            <Tiles tiles={tiles} dark />
          </div>
        )}
      </section>

      {/* O'ng: uch qadam */}
      <section className="flex flex-col gap-6 p-5 sm:p-8 lg:p-10 xl:p-12">
        {/* Telefonda: koshin fonidagi ixcham karta */}
        <div className="relative -mx-5 -mt-5 overflow-hidden bg-field p-5 sm:-mx-8 sm:-mt-8 sm:p-8 lg:hidden">
          <Koshin id="koshin-sm" size={56} />
          <div className="relative"><StudentCard {...cardProps} compact /></div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-sm text-slate-600">
            <span>{t('{n}-qadam / 3', { n: step })}</span><span className="font-semibold text-slate-900">{stepNames[step - 1]}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
            {[1, 2, 3].map((i) => <span key={i} className={`h-1.5 rounded-full transition-colors ${i <= step ? 'bg-brand-600' : 'bg-slate-200'}`} />)}
          </div>
        </div>

        {step === 1 && (
          <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (step1ok) setStep(2); }}>
            <div>
              <h1 className="text-3xl font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">{t('Kim siz?')}</h1>
              {state?.from && <p className="mt-2 text-base text-slate-600">{t("Saytdan foydalanish uchun ro'yxatdan o'ting: bepul va 1 daqiqa oladi.")}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="label !mb-0 flex flex-col gap-1.5">{t('Familiya')}
                <input className={inputCls} value={last} onChange={(e) => setLast(e.target.value)} placeholder="Karimov" autoComplete="family-name" maxLength={40} required />
              </label>
              <label className="label !mb-0 flex flex-col gap-1.5">{t('Ism')}
                <input className={inputCls} value={first} onChange={(e) => setFirst(e.target.value)} placeholder="Ali" autoComplete="given-name" maxLength={40} required />
              </label>
              <label className="label !mb-0 flex flex-col gap-1.5 sm:col-span-2"><span>{t('Otasining ismi')} <span className="text-slate-400">({t('ixtiyoriy')})</span></span>
                <input className={inputCls} value={middle} onChange={(e) => setMiddle(e.target.value)} autoComplete="additional-name" maxLength={40} />
              </label>
            </div>
            {(last.trim() && !nameOk(last)) || (first.trim() && !nameOk(first)) ? <p className="-mt-2 text-sm text-red-700">{t('Faqat harflar, kamida 2 ta')}</p> : null}

            <fieldset className="flex flex-col gap-2.5">
              <legend className="label">{t('Fakultet')}</legend>
              <div className="grid grid-cols-2 gap-2.5">
                {meta.faculties.map((f) => (
                  <button key={f.key} type="button" aria-pressed={faculty === f.key} onClick={() => setFaculty(f.key)}
                    className={`flex min-h-[76px] flex-col items-start justify-center gap-0.5 rounded-xl border-2 px-4 py-3 text-left transition ${faculty === f.key ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:border-brand-300'}`}>
                    <span className="text-xs font-extrabold uppercase tracking-[0.08em] text-brand-700">{f.key}</span>
                    <span className="text-[15px] font-semibold leading-snug text-slate-900">{t(f.name)}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2.5">
              <legend className="label">{t('Kurs')}</legend>
              <div className="grid grid-cols-4 gap-2.5">
                {[1, 2, 3, 4].map((y) => (
                  <button key={y} type="button" aria-pressed={year === y} onClick={() => setYear(y)}
                    className={`min-h-[52px] rounded-xl border-2 text-base font-bold transition ${year === y ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-900 hover:border-brand-300'}`}>
                    {t('{n}-kurs', { n: y })}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Telefonda kurs raqamlari shu yerda */}
            {tiles.length > 0 && <div className="lg:hidden"><div className="mb-2 text-sm text-slate-600">{t('Sizning kursingiz uchun ichkarida:')}</div><Tiles tiles={tiles} /></div>}

            <button type="submit" className="btn-primary min-h-[54px] text-base" disabled={!step1ok}>{t('Davom etish →')}</button>
          </form>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-5">
            <div>
              <h1 className="text-3xl font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">{t("Telegram'da «Start» bosing")}</h1>
              <p className="mt-2 text-base text-slate-600">{t("Parol kerak emas. Bot sizga 6 xonali kod yuboradi, sayt esa «Start» bosilganini o'zi sezadi.")}</p>
            </div>
            <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200">
              <div className="flex items-center gap-3 bg-[#2AABEE] px-4 py-3 text-white">
                <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 font-extrabold">U</span>
                <div><div className="font-bold">UWEDRepo bot</div><div className="text-xs opacity-85">bot</div></div>
              </div>
              <div className="flex min-h-[170px] flex-col gap-2.5 bg-[#E6EEF3] p-4" aria-live="polite">
                <div className="max-w-[85%] self-start rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[15px]">{t("Salom! Saytga kirish uchun «Start» tugmasini bosing.")}</div>
                {started && (
                  <>
                    <div className="self-end rounded-2xl rounded-br-md bg-[#D9F5C9] px-3.5 py-2 text-[15px]">/start</div>
                    <div className="max-w-[85%] self-start rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[15px]">{t('Kodingiz tayyor ✅ Uni saytga kiriting.')}</div>
                  </>
                )}
              </div>
            </div>
            {started && (
              <p className="flex items-center gap-2 rounded-xl bg-brand-100 px-4 py-3 text-[15px] font-semibold text-brand-700"><Icon name="check" size={20} />{t("Sayt «Start» bosilganini sezdi")}</p>
            )}
            <ErrorBox error={err} />
            {!started ? (
              <a href={sess?.url || '#'} target="_blank" rel="noopener noreferrer" aria-disabled={!sess}
                className={`btn min-h-[54px] bg-[#2AABEE] text-base text-white hover:bg-[#1E96D1] ${sess ? '' : 'pointer-events-none opacity-50'}`}>
                <Icon name="telegram" size={20} />{t("Telegram'ni ochish")}
              </a>
            ) : (
              <button type="button" className="btn-primary min-h-[54px] text-base" onClick={() => setStep(3)}>{t('Kodni kiritish →')}</button>
            )}
            {!started && sess && <button type="button" className="self-start text-sm font-semibold text-brand-700 underline" onClick={() => setStep(3)}>{t('Kod allaqachon keldimi? Kiritish')}</button>}
            <button type="button" className="self-start text-[15px] text-slate-600 hover:text-slate-900" onClick={() => setStep(1)}>{t('← Orqaga')}</button>
          </div>
        )}

        {step === 3 && (
          <form className="flex flex-col gap-5" onSubmit={verify}>
            <div>
              <h1 className="text-3xl font-extrabold leading-tight tracking-[-0.03em] sm:text-4xl">{verified ? t('Kod tasdiqlandi!') : t('Botdagi kodni kiriting')}</h1>
              <p className="mt-2 text-base text-slate-600">{t("Nusxa olib qo'ysangiz, raqamlar kataklarga o'zi tarqaladi.")}</p>
            </div>
            <CodeCells value={code} onChange={setCode} disabled={busy || verified} />
            <ErrorBox error={err} />
            {verified ? (
              <p className="rounded-xl bg-brand-100 px-4 py-3 text-base font-semibold text-brand-700">{t("Tayyor! Kartangiz tasdiqlandi. Saytga o'tyapmiz…")}</p>
            ) : (
              <button type="submit" className="btn-primary min-h-[54px] text-base" disabled={busy || code.length !== 6}>{busy ? t('Tekshirilmoqda…') : t('Tasdiqlash')}</button>
            )}
            <p className="text-sm text-slate-600">{t("Kodni hech kimga bermang: uni faqat shu saytga kiriting. Kod 10 daqiqa amal qiladi.")}</p>
            {!verified && <button type="button" className="self-start text-[15px] text-slate-600 hover:text-slate-900" onClick={() => setStep(2)}>{t('← Orqaga')}</button>}
          </form>
        )}

        <p className="mt-auto pt-2 text-[15px] text-slate-600">{t('Akkauntingiz bormi?')} <Link to="/login" state={state} className="font-semibold text-brand-700 underline">{t('Kirish')}</Link></p>
      </section>
    </div>
  );
}
