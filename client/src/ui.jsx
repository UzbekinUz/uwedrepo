import { useEffect } from 'react';

export const cx = (...a) => a.filter(Boolean).join(' ');

export function Button({ kind = 'primary', size = 'md', className, loading, children, ...p }) {
  const kinds = {
    primary: 'bg-navy text-white hover:bg-navy-600 active:bg-navy-800 disabled:bg-slate-300',
    secondary: 'border border-line bg-white text-navy hover:bg-navy-50 dark:border-white/15 dark:bg-white/10 dark:text-white disabled:opacity-50',
    ghost: 'text-navy hover:bg-navy-50 dark:text-sky-300 dark:hover:bg-white/10 disabled:opacity-50',
    danger: 'bg-danger-50 text-danger hover:bg-red-100 disabled:opacity-50',
    ok: 'bg-ok text-white hover:brightness-95 disabled:opacity-50',
  };
  const sizes = { sm: 'min-h-[36px] px-3 text-sm', md: 'min-h-[44px] px-4', lg: 'min-h-[52px] px-5 text-[17px]' };
  return (
    <button className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed', kinds[kind], sizes[size], className)} disabled={loading || p.disabled} {...p}>
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

export function Spinner({ small }) {
  return <span className={cx('inline-block animate-spin rounded-full border-2 border-current border-t-transparent', small ? 'h-4 w-4' : 'h-6 w-6')} aria-hidden />;
}

export function Loading({ text }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-muted" role="status">
      <Spinner />
      {text && <span className="text-sm">{text}</span>}
    </div>
  );
}

export function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block text-sm font-medium text-ink dark:text-[var(--text)]">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}

const inputCls = 'w-full min-h-[44px] rounded-xl border border-line bg-white px-3 text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/15';
export const Input = ({ className, ...p }) => <input className={cx(inputCls, className)} {...p} />;
export const Select = ({ className, children, ...p }) => (
  <select className={cx(inputCls, 'pr-8', className)} {...p}>
    {children}
  </select>
);
const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);
/** 24 soatlik, 15 daqiqalik qadamli vaqt tanlash (brauzer AM/PM ko'rsatmasligi uchun) */
export const TimeSelect = ({ className, value, onChange, placeholder, ...p }) => (
  <select className={cx(inputCls, 'w-[88px] px-2 tabular', className)} value={value} onChange={(e) => onChange(e.target.value)} {...p}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
  </select>
);
export const Textarea = ({ className, ...p }) => <textarea className={cx(inputCls, 'py-2', className)} rows={3} {...p} />;

export function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-[44px] items-center gap-3 text-left">
      <span className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-ok' : 'bg-slate-300')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
      {label && <span className="text-sm">{label}</span>}
    </button>
  );
}

/** Pastdan chiqadigan oyna (mobil) / markazdagi oyna (desktop) */
export function Sheet({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="relative flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface" aria-label="Yopish">
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="border-t border-line px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

export function Alert({ kind = 'error', children }) {
  const k = { error: 'bg-danger-50 text-danger', ok: 'bg-ok-50 text-ok', info: 'bg-navy-50 text-navy' }[kind];
  return <div className={cx('rounded-xl px-3 py-2 text-sm', k)} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Badge({ kind = 'muted', children }) {
  const k = {
    muted: 'bg-surface text-muted',
    ok: 'bg-ok-50 text-ok',
    danger: 'bg-danger-50 text-danger',
    navy: 'bg-navy-50 text-navy',
    warn: 'bg-amber-50 text-amber-700',
  }[kind];
  return <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', k)}>{children}</span>;
}

export function Avatar({ name, url, size = 44 }) {
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  if (url) return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full bg-navy-50 font-semibold text-navy" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}

export function Empty({ children }) {
  return <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{children}</div>;
}
