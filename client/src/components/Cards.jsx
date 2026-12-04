import { Link } from 'react-router-dom';
import { Stars } from './ui.jsx';
import { FollowButton } from './Follow.jsx';
import { t } from '../lib/i18n.js';
import { money, FORMAT_LABEL, LANG_LABEL, EXAM_LABEL, MONTHS, dateLong, daysLeft, tz } from '../lib/format.js';

export function TutorCard({ t: tutor }) {
  const name = tutor.user?.name?.trim() || '?';
  return (
    <Link to={`/tutors/${tutor._id}`} className="card-link group flex h-full flex-col gap-4 rounded-2xl p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-lg font-bold text-white">{Array.from(name)[0]}</div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-bold leading-tight text-slate-900" title={name}>{name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {tutor.ratingCount ? <Stars value={tutor.ratingAvg} count={tutor.ratingCount} size="text-sm" /> : <span className="text-slate-500">{t('Yangi repetitor')}</span>}
            {tutor.featured && <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">★ {t('Tavsiya')}</span>}
          </div>
        </div>
      </div>
      <p className="line-clamp-2 text-base text-slate-800">{tutor.headline}</p>
      <div className="flex flex-wrap gap-1.5">
        {tutor.subjects?.slice(0, 3).map((s) => <span key={s._id} className="chip bg-slate-100 text-slate-700">{s.name}</span>)}
        {tutor.subjects?.length > 3 && <span className="chip bg-slate-100 text-slate-600">+{tutor.subjects.length - 3}</span>}
      </div>
      <div className="text-sm text-slate-500">{tutor.formats.map((f) => FORMAT_LABEL[f]).join(' · ')} · {tutor.languages.map((l) => LANG_LABEL[l]).join(', ')}</div>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div>
          <div className="whitespace-nowrap text-xl font-extrabold tracking-tight text-brand-700">{money(tutor.pricePerHour)}</div>
          <div className="text-xs text-slate-500">{t('soatiga')}</div>
        </div>
        <span className="whitespace-nowrap rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition group-hover:bg-brand-700">{t('Bron qilish →')}</span>
      </div>
    </Link>
  );
}

export function ExamRow({ e }) {
  const left = daysLeft(e.date);
  const tone = left <= 7 ? 'text-red-700' : left <= 21 ? 'text-amber-700' : 'text-brand-700';
  return (
    <Link to={`/subjects/${e.subject?._id}`} className="card-link flex items-center gap-5 p-5 sm:p-6">
      <div className={`w-24 shrink-0 text-center ${tone}`}>
        <div className="text-5xl font-extrabold leading-none tracking-[-0.04em]">{Math.max(left, 0)}</div>
        <div className="mt-1 text-sm font-medium">{t('kun')}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-lg font-bold text-slate-900">{e.subject?.name}</div>
        <div className="text-sm text-slate-700">{EXAM_LABEL[e.type]} · {dateLong(e.date)}</div>
        {e.note && <div className="text-sm text-slate-600">{t(e.note)}</div>}
      </div>
      <span className="hidden text-sm font-semibold text-brand-700 sm:inline">{t('Tayyorlanish →')}</span>
    </Link>
  );
}

/** Fan kartasi: butun karta fan sahifasiga olib boradi, yulduzcha — alohida tugma (havola ichida emas) */
export function SubjectCard({ s, big = false }) {
  return (
    <div className={`card-link relative flex flex-col ${big ? 'min-h-[10rem] gap-3 p-6' : 'gap-1 p-5'}`}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-xl bg-brand-50 font-display font-bold text-brand-700 ${big ? 'h-11 w-11 text-lg' : 'h-10 w-10'}`}>{Array.from(s.name.trim())[0] || '?'}</span>
        <div className="min-w-0 flex-1 pt-1.5">
          <Link to={`/subjects/${s._id}`} className={`font-bold leading-snug text-slate-900 after:absolute after:inset-0 after:rounded-2xl after:content-[''] ${big ? 'text-xl' : 'text-base'}`}>{s.name}</Link>
          {s.category === 'extra' && <span className="chip ml-2 bg-brand-50 align-middle text-brand-700">{t("Qo'shimcha")}</span>}
        </div>
        <FollowButton subjectId={s._id} name={s.name} className="-mr-2 -mt-1" />
      </div>
      {big && s.description && <p className="line-clamp-2 text-sm text-slate-600">{s.description}</p>}
      <div className={`text-sm text-slate-500 ${big ? 'mt-auto' : 'pl-[3.25rem]'}`}>
        {s.tutorCount ? t('{n} ta repetitor', { n: s.tutorCount }) : t("Repetitor hali yo'q")} · {t('konspekt va testlar')}
      </div>
    </div>
  );
}

/** Sana kvadrati: oy (qisqa) va kun */
export function DateBox({ iso, strong = false }) {
  const x = tz(iso);
  return (
    <span className={`flex h-14 w-[3.25rem] shrink-0 flex-col items-center justify-center rounded-xl ${strong ? 'bg-brand-600 text-white' : 'bg-white text-slate-900 ring-1 ring-inset ring-slate-300'}`}>
      <span className={`text-[11px] font-semibold uppercase ${strong ? 'text-brand-50' : 'text-slate-500'}`}>{MONTHS[x.m].slice(0, 3)}</span>
      <span className="text-lg font-bold leading-none">{x.d}</span>
    </span>
  );
}

/** «N kun qoldi» — bugun/ertaga alohida */
export function leftLabel(iso) {
  const n = daysLeft(iso);
  if (n <= 0) return t('Bugun');
  if (n === 1) return t('Ertaga');
  return t('{n} kun qoldi', { n });
}
