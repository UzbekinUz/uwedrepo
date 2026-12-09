import { useEffect, useRef, useState } from 'react';
import { cx, Loading } from '../ui.jsx';
import { dayParts } from '../lib/format.js';
import { tr } from '../lib/i18n.js';
import { haptic } from '../lib/tg.js';

/**
 * 14 kunlik kalendar tasmasi + shu kundagi bo'sh slotlar.
 * loadDays() -> [{date, count}], loadSlots(date) -> [{start, time}]
 */
export default function DateTimePicker({ lang, loadDays, loadSlots, selected, onPick, reloadKey }) {
  const T = tr(lang);
  const [days, setDays] = useState(null);
  const [date, setDate] = useState(null);
  const [slots, setSlots] = useState(null);
  const [error, setError] = useState('');
  const strip = useRef(null);

  useEffect(() => {
    let alive = true;
    setDays(null);
    loadDays()
      .then((list) => {
        if (!alive) return;
        setDays(list);
        const keep = selected && list.find((d) => d.date === selected.slice(0, 10) && d.count);
        setDate((keep || list.find((d) => d.count > 0))?.date || null);
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    if (!date) return undefined;
    let alive = true;
    setSlots(null);
    loadSlots(date)
      .then((s) => alive && setSlots(s))
      .catch((e) => alive && setError(e.message));
    strip.current?.querySelector(`[data-date="${date}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, reloadKey]);

  if (error) return <p className="py-6 text-center text-sm text-danger">{error}</p>;
  if (!days) return <Loading />;
  if (!days.some((d) => d.count > 0)) return <p className="py-8 text-center text-sm tg-hint">{T.noDays}</p>;

  const groups = [
    [T.morning, (s) => s.time < '12:00'],
    [T.day, (s) => s.time >= '12:00' && s.time < '17:00'],
    [T.evening, (s) => s.time >= '17:00'],
  ];

  return (
    <div>
      <div ref={strip} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="listbox" aria-label={T.date}>
        {days.map((d) => {
          const p = dayParts(d.date, lang);
          const active = d.date === date;
          const off = d.count === 0;
          return (
            <button
              key={d.date}
              data-date={d.date}
              role="option"
              aria-selected={active}
              disabled={off}
              onClick={() => {
                haptic();
                setDate(d.date);
              }}
              className={cx(
                'flex min-h-[64px] w-[54px] shrink-0 flex-col items-center justify-center rounded-xl border text-sm transition',
                active ? 'border-navy bg-navy text-white' : 'tg-line border bg-transparent',
                off && 'opacity-35'
              )}
            >
              <span className={cx('text-xs', active ? 'text-white/80' : 'tg-hint')}>{p.dow}</span>
              <span className="text-lg font-semibold tabular">{p.day}</span>
              {!off && !active && <span className="mt-0.5 h-1 w-1 rounded-full bg-ok" aria-hidden />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm tg-hint">{date && `${dayParts(date, lang).day} ${dayParts(date, lang).month}`}</p>

      <div className="mt-3 space-y-4">
        {!slots && <Loading />}
        {slots && !slots.length && <p className="py-6 text-center text-sm tg-hint">{T.noSlots}</p>}
        {slots &&
          groups.map(([label, fn]) => {
            const list = slots.filter(fn);
            if (!list.length) return null;
            return (
              <section key={label}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide tg-hint">{label}</h3>
                <div className="grid grid-cols-4 gap-2">
                  {list.map((s) => {
                    const on = selected === s.start;
                    return (
                      <button
                        key={s.start}
                        onClick={() => {
                          haptic();
                          onPick(s.start);
                        }}
                        aria-pressed={on}
                        className={cx(
                          'min-h-[44px] rounded-xl border text-[15px] font-medium tabular transition',
                          on ? 'border-ok bg-ok text-white' : 'border-ok/40 text-ok hover:bg-ok-50 dark:hover:bg-white/5'
                        )}
                      >
                        {s.time}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
      </div>
    </div>
  );
}
