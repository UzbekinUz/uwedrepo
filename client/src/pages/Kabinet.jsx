import { Link } from 'react-router-dom';
import { useSeo } from '../lib/seo.js';
import { useApp } from '../context/App.jsx';
import PrefPicker from '../components/PrefPicker.jsx';
import { DateBox, leftLabel } from '../components/Cards.jsx';
import { FollowButton } from '../components/Follow.jsx';
import { Icon, InfoTip } from '../components/Motion.jsx';
import { ErrorBox, Spinner, useFetch } from '../components/ui.jsx';
import { qs } from '../api.js';
import { t } from '../lib/i18n.js';
import { EXAM_LABEL, STATUS, dateTime } from '../lib/format.js';

const box = 'card flex flex-col gap-4 p-5 sm:p-6';

/** Toshkent vaqti bo'yicha soat:daqiqa */
const clock = (iso) => {
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

function Bar({ value, label, dark = false }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label} className={`h-2 overflow-hidden rounded-full ${dark ? 'bg-white/15' : 'bg-slate-100'}`}>
      <div className={`h-full rounded-full ${dark ? 'bg-[#7FD6CF]' : 'bg-brand-600'}`} style={{ width: `${v}%` }} />
    </div>
  );
}

function CardHead({ title, to, link, tip }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-1.5 text-lg font-bold text-slate-900">{title}{tip && <InfoTip text={tip} />}</h2>
      {to && <Link to={to} className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">{link}</Link>}
    </div>
  );
}

/** Qolgan joydan davom etish: tugallanmagan test, bo'lmasa oxirgi test, bo'lmasa — birinchi test taklifi */
function Continue({ open, last }) {
  const dark = 'flex flex-col gap-4 rounded-2xl bg-[#0A3F3D] p-5 text-white sm:p-6';
  if (open) {
    return (
      <section className={dark} aria-labelledby="davom">
        <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#9FE0DA]">{t('Tugallanmagan test')}</span>
        <div>
          <h2 id="davom" className="text-xl font-bold leading-snug">{open.quiz.title}</h2>
          <p className="mt-1 text-[15px] text-[#CFE3E1]">{open.subject?.name}{open.until ? ` · ${t('{d} gacha topshiring', { d: clock(open.until) })}` : ''}</p>
        </div>
        <Link to={`/quizzes/${open.quiz._id}`} className="btn self-start bg-white text-[#0A3F3D] hover:bg-brand-50">{t('Davom ettirish')}</Link>
      </section>
    );
  }
  if (last) {
    const pct = last.total ? (last.score / last.total) * 100 : 0;
    return (
      <section className={dark} aria-labelledby="davom">
        <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#9FE0DA]">{t('Oxirgi yechgan testingiz')}</span>
        <div>
          <h2 id="davom" className="text-xl font-bold leading-snug">{last.quiz.title}</h2>
          <p className="mt-1 text-[15px] text-[#CFE3E1]">{last.subject?.name} · {t('{a} / {n} to\'g\'ri', { a: last.score, n: last.total })}</p>
        </div>
        <Bar value={pct} dark label={t('Natija')} />
        <div className="flex flex-wrap gap-2">
          <Link to={`/quizzes/${last.quiz._id}`} className="btn bg-white text-[#0A3F3D] hover:bg-brand-50">{t('Qayta yechish')}</Link>
          <Link to="/quizzes" className="btn bg-white/10 text-white hover:bg-white/20">{t('Boshqa testlar')}</Link>
        </div>
      </section>
    );
  }
  return (
    <section className={dark} aria-labelledby="davom">
      <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#9FE0DA]">{t('Boshlash')}</span>
      <h2 id="davom" className="text-xl font-bold leading-snug">{t('Birinchi mashq testingizni yeching')}</h2>
      <p className="text-[15px] text-[#CFE3E1]">{t("Natija darhol chiqadi, xato javoblar izohi bilan ko'rinadi. Shundan keyin bu yerda tayyorligingiz paydo bo'ladi.")}</p>
      <Link to="/quizzes" className="btn self-start bg-white text-[#0A3F3D] hover:bg-brand-50">{t('Testlarni ochish')}</Link>
    </section>
  );
}

export default function Kabinet() {
  const { user, pref, meta } = useApp();
  useSeo('Shaxsiy kabinet', '', { noindex: true });
  // Kuzatish ro'yxati o'zgarsa (yulduzcha bosilsa) kabinet qayta yuklanadi
  const follows = (user?.followedSubjects || []).join(',');
  const { data, loading, error } = useFetch(`/me/dashboard${qs({ faculty: pref?.faculty, year: pref?.year })}`, [follows]);
  const faculty = meta?.faculties?.find((f) => f.key === (data?.course?.faculty || pref?.faculty));
  const first = user?.firstName || user?.name?.split(' ')[0] || '';

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,4vw,2.5rem)] font-bold leading-tight tracking-[-0.02em] text-slate-900">{t('Salom, {name}!', { name: first })}</h1>
          <p className="mt-2 text-base text-slate-600">
            {data?.course ? `${faculty ? t(faculty.name) : ''} · ${t('{n}-kurs', { n: data.course.year })} · ` : ''}{t('Bugun nimadan boshlaymiz?')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/my" className="btn-ghost">{t('Darslarim')}</Link>
          <Link to="/quizzes" className="btn-primary">{t('Test yechish')}</Link>
        </div>
      </div>

      {!pref && (
        <div className="card flex flex-col gap-3 p-5">
          <p className="font-semibold text-slate-900">{t("Kursingizni tanlang — kabinet sizning fanlaringiz va nazoratlaringizni ko'rsatadi:")}</p>
          <PrefPicker />
        </div>
      )}

      <ErrorBox error={error} />
      {loading && !data ? <Spinner /> : data && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Continue open={data.openSession} last={data.lastAttempt} />

          <section className={box} aria-label={t('Mening nazoratlarim')}>
            <CardHead title={t('Mening nazoratlarim')} to="/calendar" link={t('Kalendar →')} />
            {data.exams.length ? data.exams.map((e, i) => (
              <div key={e._id} className="flex items-center gap-3.5">
                <DateBox iso={e.date} strong={i === 0} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-slate-900">{e.subject.name}</div>
                  <div className="text-sm text-slate-600">{EXAM_LABEL[e.type]} · {leftLabel(e.date)}</div>
                </div>
                <Link to={`/subjects/${e.subject._id}`} className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">{t('Tayyorlanish')}</Link>
              </div>
            )) : <p className="text-sm text-slate-600">{t("Yaqin kunlarda nazorat yo'q. Sanalar kiritilganda shu yerda chiqadi.")}</p>}
          </section>

          <section className={box} aria-label={t("Fanlar bo'yicha tayyorlik")}>
            <CardHead title={t("Fanlar bo'yicha tayyorlik")} tip={t("Har bir fandagi testlar bo'yicha eng yaxshi natijangizning o'rtachasi. Hali yechilmagan test 0% deb hisoblanadi.")} />
            {data.readiness.length ? data.readiness.map((r) => (
              <Link key={r.subject._id} to={`/subjects/${r.subject._id}`} className="group flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="truncate font-semibold text-slate-900 group-hover:text-brand-700">{r.subject.name}</span>
                  <span className="shrink-0 font-semibold text-slate-900">{r.percent}%</span>
                </div>
                <Bar value={r.percent} label={r.subject.name} />
                <span className="text-xs text-slate-500">{t('{a} / {n} test yechilgan', { a: r.attempted, n: r.total })}</span>
              </Link>
            )) : <p className="text-sm text-slate-600">{t("Fanlaringiz bo'yicha mashq testlari hali yo'q yoki siz hali test yechmagansiz.")}</p>}
          </section>

          <section className={box} aria-label={t('Xatolarim')}>
            <CardHead title={t('Xatolarim')} />
            <p className="text-[15px] leading-relaxed text-slate-600">{t("Testlarda noto'g'ri javob bergan savollaringiz bir joyda yig'iladi. Ularni qayta ishlab, bo'shliqni yoping.")}</p>
            <div className="flex items-center gap-4 rounded-xl bg-amber-50 p-4">
              <span className="font-display text-3xl font-bold text-amber-800">{data.mistakes}</span>
              <span className="text-sm text-amber-900">{t('ta savolda xato qilgansiz (har testning oxirgi urinishi)')}</span>
            </div>
            <Link to="/mistakes" className="btn-ghost self-start">{data.premium ? t('Xatolar ustida ishlash') : t('Xatolar ustida ishlash · ★ Premium')}</Link>
          </section>

          <section className={box} aria-label={t('Yozilgan darslarim')}>
            <CardHead title={t('Yozilgan darslarim')} to="/my" link={t('Barchasi →')} />
            {data.lessons.length ? data.lessons.map((b) => (
              <Link key={b._id} to="/my" className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 transition hover:bg-brand-50">
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700">{Array.from(b.tutor || '?')[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-slate-900">{b.tutor} · {b.subject}</span>
                  <span className="block text-sm text-slate-600">{dateTime(b.startsAt)}</span>
                </span>
                <span className={`chip shrink-0 ${STATUS[b.status]?.cls || ''}`}>{STATUS[b.status]?.label}</span>
              </Link>
            )) : (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-slate-600">{t("Hozircha rejalashtirilgan dars yo'q.")}</p>
                <Link to="/tutors" className="btn-ghost">{t('Repetitor topish')}</Link>
              </div>
            )}
            {data.lessonCount > data.lessons.length && <p className="text-xs text-slate-500">{t('Yana {n} ta dars', { n: data.lessonCount - data.lessons.length })}</p>}
          </section>

          <section className={box} aria-label={t('Kuzatayotgan fanlarim')}>
            <CardHead title={t('Kuzatayotgan fanlarim')} to="/subjects" link={t("Fan qo'shish")} />
            {data.followed.length ? data.followed.map((f) => (
              <div key={f._id} className="flex items-center gap-2">
                <Link to={`/subjects/${f._id}`} className="min-w-0 flex-1 truncate text-[15px] font-semibold text-slate-900 hover:text-brand-700">{f.name}</Link>
                {f.newMaterials > 0
                  ? <span className="chip shrink-0 bg-brand-50 text-brand-700">{t('{n} ta yangi', { n: f.newMaterials })}</span>
                  : <span className="shrink-0 text-xs text-slate-500">{t("Yangilik yo'q")}</span>}
                <FollowButton subjectId={f._id} name={f.name} />
              </div>
            )) : (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-slate-600">{t("Fan kartasidagi ★ ni bosing: yangi material tasdiqlansa Telegram'da xabar keladi va fan shu yerda ko'rinadi.")}</p>
                <Link to="/subjects" className="btn-ghost"><Icon name="star" size={18} />{t("Fanlarni ko'rish")}</Link>
              </div>
            )}
            {data.followed.length > 0 && <p className="text-xs text-slate-500">{t("«Yangi» — oxirgi 14 kunda qo'shilgan materiallar.")}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
