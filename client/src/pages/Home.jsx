import { useState } from 'react';
import { useSeo } from '../lib/seo.js';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/App.jsx';
import PrefPicker from '../components/PrefPicker.jsx';
import { DateBox, leftLabel, SubjectCard, TutorCard } from '../components/Cards.jsx';
import { Accordion, Icon, Item, Reveal, Stagger } from '../components/Motion.jsx';
import { Spinner, useFetch } from '../components/ui.jsx';
import { qs } from '../api.js';
import { t } from '../lib/i18n.js';
import { EXAM_LABEL } from '../lib/format.js';

const wrap = 'mx-auto max-w-6xl px-4 sm:px-6';

// Matnlar funksiya ichida: til almashganda qayta hisoblanadi
const tasks = () => [
  { icon: 'person', to: '/tutors', title: t('Repetitor topish'), text: t("Fan bo'yicha yuqori kurs talabalaridan yordam oling.") },
  { icon: 'file', to: '/materials', title: t("Konspekt o'qish"), text: t("Har bir fan bo'yicha mavzulashtirilgan materiallar.") },
  { icon: 'check', to: '/quizzes', title: t('Test yechish'), text: t('Mashq savollari: natija darhol, xatolar izohi bilan.') },
  { icon: 'calendar', to: '/calendar', title: t('Nazorat sanalari'), text: t('Oraliq va yakuniy nazoratlar bitta kalendarda.') },
  { icon: 'users', to: '/subjects', title: t('Fan guruhlari'), text: t('Kursdoshlar bilan Telegram guruhida birga tayyorlaning.') },
];

const trust = (meta) => [
  { icon: 'shield', title: t('Tekshirilgan repetitorlar'), text: t("Har bir anketani admin ko'rib chiqadi. Tasdiqlanmagan profil katalogda ko'rinmaydi.") },
  { icon: 'percent', title: t('Birinchi darsga {n}% chegirma', { n: meta.firstLessonDiscount }), text: t('Platformada birinchi marta dars olsangiz, narxdan chegirma bron paytida avtomatik hisoblanadi.') },
  { icon: 'star', title: t('Haqiqiy baho va sharhlar'), text: t("Sharhni faqat shu repetitordan dars olgan talaba qoldira oladi — soxta sharh bo'lmaydi. Reyting har yangi bahodan keyin yangilanadi.") },
];

const stepsStudent = () => [
  { title: t('Fakultet va kursni tanlang'), text: t("Birinchi sahifada tanlaysiz, keyin tanlov eslab qolinadi va hamma sahifa shunga moslashadi.") },
  { title: t("Telegram orqali ro'yxatdan o'ting"), text: t("Botda Start tugmasini bosasiz, bot kod beradi, kodni saytga kiritasiz. Parol shart emas.") },
  { title: t('Repetitorni tanlang, vaqtni belgilang'), text: t("Narx va reytingni taqqoslaysiz, bo'sh soatlardan birini tanlab bron yuborasiz.") },
  { title: t('Repetitor tasdiqlaydi'), text: t("Tasdiqdan keyin Telegram aloqasi ochiladi va «To'lash» tugmasi chiqadi.") },
  { title: t("To'laysiz va dars o'tadi"), text: t("To'lov platforma ichida. Dars o'tgach repetitor «Dars o'tdi» deb belgilaydi. Hozir pilot rejim: haqiqiy pul yechilmaydi.") },
  { title: t('Baho berasiz'), text: t("Faqat o'tgan darsga baho va sharh qoldirish mumkin: reyting shunday halol bo'lib qoladi.") },
];
const stepsTutor = (meta) => [
  { title: t("Anketani to'ldirasiz"), text: t("Fanlar, soatlik narx, dars tili, format va haftalik bo'sh vaqtlaringizni kiritasiz.") },
  { title: t('Admin tasdiqlaydi'), text: t("Tekshiruvdan keyin katalogda ko'rinasiz. Anketani istalgan vaqt yangilashingiz mumkin.") },
  { title: t('Bronlarni qabul qilasiz'), text: t("Talaba tanlagan vaqt sizga keladi: tasdiqlaysiz yoki rad etasiz. Band vaqtga ikkinchi bron tushmaydi.") },
  { title: t('Dars berasiz va daromad olasiz'), text: t("Har bir to'lovdan platforma {n}% komissiya oladi, qolgani sizniki. Talaba uchun foydalanish bepul.", { n: meta.commission }) },
];

const faq = (meta) => [
  [t('Sayt bepulmi?'), t("Talabalar uchun foydalanish bepul. Platforma faqat repetitor olgan to'lovdan {n}% komissiya oladi.", { n: meta.commission })],
  [t("To'lov haqiqiymi?"), t("Hozir pilot rejim: «To'lash» tugmasi bosilganda haqiqiy pul yechilmaydi, jarayon sinovdan o'tkazilmoqda. Click va Payme ulanganda bu haqda e'lon qilinadi.")],
  [t('Darsni bekor qila olamanmi?'), t("Ha. To'langan darsni boshlanishiga {h} soatdan ko'p qolganda bekor qilsangiz, to'lov qaytariladi; kamroq qolsa — qaytarilmaydi. Repetitor o'zi rad etsa, pul har doim qaytariladi.", { h: meta.cancelHours })],
  [t('Sharhlarga ishonsa bo\'ladimi?'), t("Sharhni faqat dars o'tgan bron egasi qoldiradi va bitta bronga faqat bitta sharh mumkin. Shuning uchun soxta sharh yozib bo'lmaydi.")],
  [t('Nega Telegram orqali kirish?'), t("Ko'p talaba Telegramdan foydalanadi. Kod bir martalik, parol kerak emas. Ismingiz va username'ingiz akkauntga ulanadi, telefon raqami esa ixtiyoriy.")],
  [t('Kontaktlarim kimga ko\'rinadi?'), t("Telegram username va telefon faqat tasdiqlangan bronda, shu bronning ikkinchi tomoniga ko'rinadi. Katalogda hech kimga ko'rsatilmaydi.")],
  [t("Repetitor bo'lish uchun nima kerak?"), t("Ro'yxatdan o'ting va «Repetitor bo'lish» sahifasidagi anketani to'ldiring. Admin tasdiqlagach katalogda ko'rinasiz.")],
  [t('Nazorat sanalari qayerdan olinadi?'), t("Sanalarni admin kiritadi. Hozircha demo sanalar turibdi; rasmiy jadval e'lon qilingach yangilanadi. Muhim sanani doim dekanat jadvali bilan solishtiring.")],
];

/** Hero o'ng tomoni: yaqin nazoratlar; ular bo'lmasa — mashq testlari */
function UpcomingCard({ exams, quizzes }) {
  if (exams?.length) {
    return (
      <aside className="card flex flex-col gap-3 p-5 shadow-[0_12px_32px_rgba(10,60,58,0.08)] sm:p-6" aria-labelledby="yaqin">
        <div className="flex items-center justify-between gap-3">
          <h2 id="yaqin" className="text-lg font-bold">{t('Yaqin nazoratlar')}</h2>
          <Link to="/calendar" className="text-sm font-semibold text-brand-700 hover:underline">{t('Kalendar →')}</Link>
        </div>
        {exams.slice(0, 3).map((e, i) => (
          <Link key={e._id} to={`/subjects/${e.subject?._id}`} className="flex items-center gap-3.5 rounded-xl bg-slate-50 p-3 transition hover:bg-brand-50">
            <DateBox iso={e.date} strong={i === 0} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{e.subject?.name}</span>
              <span className="block text-sm text-slate-600">{EXAM_LABEL[e.type]} · {leftLabel(e.date)}</span>
            </span>
          </Link>
        ))}
      </aside>
    );
  }
  if (quizzes?.length) {
    return (
      <aside className="card flex flex-col gap-3 p-5 sm:p-6" aria-labelledby="mashq">
        <div className="flex items-center justify-between gap-3">
          <h2 id="mashq" className="text-lg font-bold">{t('Nazoratga tayyorlaning')}</h2>
          <Link to="/quizzes" className="text-sm font-semibold text-brand-700 hover:underline">{t('Barchasi →')}</Link>
        </div>
        {quizzes.slice(0, 3).map((q) => (
          <Link key={q._id} to={`/quizzes/${q._id}`} className="flex items-center gap-3.5 rounded-xl bg-slate-50 p-3 transition hover:bg-brand-50">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon name="check" size={22} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{q.title}</span>
              <span className="block text-sm text-slate-600">{q.subject?.name} · {t('{n} ta savol', { n: q.count })}</span>
            </span>
          </Link>
        ))}
      </aside>
    );
  }
  return null;
}

export default function Home() {
  const { pref, meta } = useApp();
  const navigate = useNavigate();
  const filter = qs({ faculty: pref?.faculty, year: pref?.year });
  const exams = useFetch(`/exams${filter}`);
  const tutors = useFetch(`/tutors${filter}`);
  const subjects = useFetch(`/subjects${filter}`);
  const stats = useFetch('/stats');
  const quizzes = useFetch('/quizzes');
  const [who, setWho] = useState('student');
  const [q, setQ] = useState('');
  useSeo("UWEDRepo: UWED talabalari uchun repetitor, material va testlar", "UWEDRepo: UWED talabalari uchun repetitorlar, o'quv materiallari, mashq testlari, nazorat sanalari kalendari va fan guruhlari bitta saytda.");
  const steps = who === 'student' ? stepsStudent() : stepsTutor(meta);
  const nums = stats.data ? [[stats.data.tutors, t('tekshirilgan repetitor')], [stats.data.materials, t('material')], [stats.data.quizzes, t('mashq testi')]].filter(([n]) => n) : [];
  const search = (e) => { e.preventDefault(); navigate(`/subjects${qs({ q: q.trim() })}`); };
  const mySubjects = subjects.data?.filter((s) => s.category !== 'extra') || [];

  return (
    <>
      {/* 1. Hero: qidiruv, kurs tanlovi, yaqin nazoratlar */}
      <section className="border-b border-slate-200 bg-white">
        <div className={`${wrap} grid grid-cols-1 gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center lg:gap-14`}>
          <motion.div className="flex flex-col gap-6" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            <span className="self-start rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700">{t('Pilot · talabalar uchun bepul')}</span>
            <h1 className="text-[clamp(2.2rem,5vw,3.5rem)] font-bold leading-[1.04] tracking-[-0.03em] text-slate-900">{t("O'qish uchun kerak bo'lgan hamma narsa — bir joyda")}</h1>
            <p className="max-w-xl text-lg leading-relaxed text-slate-600">{t("Repetitorlar, konspektlar, mashq testlari va nazorat sanalari. Kursingizni tanlang — qolganini sayt o'zi tartiblab beradi.")}</p>
            <form role="search" onSubmit={search} className="flex max-w-xl flex-wrap gap-2">
              <label htmlFor="hero-q" className="sr-only">{t('Qidirish')}</label>
              <div className="flex min-h-[52px] flex-[1_1_18rem] items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 focus-within:border-brand-600">
                <Icon name="search" size={20} className="shrink-0 text-slate-500" />
                <input id="hero-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Fan nomi, masalan: Ekonomika')} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400" />
              </div>
              <button type="submit" className="btn-primary min-h-[52px] px-6 text-base">{t('Qidirish')}</button>
            </form>
            <div className="max-w-xl">
              <div className="mb-2 text-sm font-medium text-slate-600">{t('Fakultet va kursingizni tanlang:')}</div>
              <PrefPicker />
            </div>
            {mySubjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-slate-500">{t('Sizning fanlaringiz:')}</span>
                {mySubjects.slice(0, 4).map((s) => (
                  <Link key={s._id} to={`/subjects/${s._id}`} className="rounded-full bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-700 transition hover:bg-brand-100">{s.name}</Link>
                ))}
              </div>
            )}
            {nums.length > 0 && (
              <dl className="flex flex-wrap gap-x-10 gap-y-4 border-t border-slate-200 pt-5">
                {nums.map(([n, l]) => (
                  <div key={l} className="flex flex-col">
                    <dt className="order-2 text-sm text-slate-600">{l}</dt>
                    <dd className="order-1 font-display text-3xl font-bold tracking-tight text-slate-900">{n}</dd>
                  </div>
                ))}
              </dl>
            )}
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}>
            {exams.loading || quizzes.loading ? <Spinner /> : <UpcomingCard exams={exams.data} quizzes={quizzes.data} />}
          </motion.div>
        </div>
      </section>

      {/* 2. Bugun nima qilmoqchisiz: har bir bo'lim — bitta vazifa */}
      <section className={`${wrap} pt-16 sm:pt-20`}>
        <Reveal>
          <h2 className="h-section">{t('Bugun nima qilmoqchisiz?')}</h2>
          <p className="mt-2 text-lg text-slate-600">{t("Beshta bo'lim — har biri bitta vazifa uchun.")}</p>
        </Reveal>
        <Stagger className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {tasks().map((x) => (
            <Item key={x.to + x.icon}>
              <Link to={x.to} className="card-link group flex h-full flex-col gap-3 p-5 sm:p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon name={x.icon} size={22} /></span>
                <span className="text-lg font-bold leading-tight text-slate-900">{x.title}</span>
                <span className="text-sm leading-relaxed text-slate-600">{x.text}</span>
              </Link>
            </Item>
          ))}
        </Stagger>
      </section>

      {/* 3. Kursingiz bo'yicha fanlar (yulduzcha — kuzatish) */}
      <section className={`${wrap} pt-16 sm:pt-20`}>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <Reveal>
            <h2 className="h-section">{t("Kursingiz bo'yicha fanlar")}</h2>
            <p className="mt-2 max-w-2xl text-lg text-slate-600">{t("Fanni tanlang — konspekt, test va repetitorlar bitta sahifada. ★ bosib kuzatsangiz, yangi material qo'shilganda Telegram'da xabar keladi.")}</p>
          </Reveal>
          <Link to="/subjects" className="font-semibold text-brand-700 hover:underline">{t('Barcha fanlar →')}</Link>
        </div>
        {!pref ? (
          <div className="card flex flex-col gap-3 p-6">
            <p className="font-semibold text-slate-900">{t('Fakultet va kursingizni tanlang:')}</p>
            <PrefPicker />
          </div>
        ) : subjects.loading ? <Spinner /> : !mySubjects.length ? (
          <div className="card p-6 text-slate-600">{t("Bu kurs uchun fanlar hali kiritilmagan. Admin panel orqali qo'shiladi.")}</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mySubjects.slice(0, 9).map((s) => <SubjectCard key={s._id} s={s} />)}
          </div>
        )}
      </section>

      {/* 4. Repetitorlar va ishonch belgilari */}
      <section className={`${wrap} pt-16 sm:pt-20`}>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <Reveal>
            <h2 className="h-section">{t('Tavsiya etilgan repetitorlar')}</h2>
            <p className="mt-2 text-lg text-slate-600">{t("Narx, reyting va sharhlar ochiq. Har bir repetitor tekshirilgan.")}</p>
          </Reveal>
          <Link to="/tutors" className="font-semibold text-brand-700 hover:underline">{t('Barcha repetitorlar →')}</Link>
        </div>
        {tutors.loading ? <Spinner /> : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tutors.data?.slice(0, 3).map((x) => <TutorCard key={x._id} t={x} />)}
            {!tutors.data?.length && <div className="card p-8 text-base text-slate-600 sm:col-span-3">{t("Bu kurs uchun repetitorlar hali yo'q.")} <Link to="/tutor" className="font-semibold text-brand-700 underline">{t("Birinchi bo'ling!")}</Link></div>}
          </div>
        )}
        <ul className="mt-8 grid gap-6 md:grid-cols-3">
          {trust(meta).map((x) => (
            <li key={x.icon} className="flex gap-3">
              <span className="mt-0.5 shrink-0 text-brand-600"><Icon name={x.icon} size={24} /></span>
              <span className="text-sm leading-relaxed text-slate-600"><b className="block text-base text-slate-900">{x.title}</b>{x.text}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 5. Qanday ishlaydi */}
      <section className="mt-20 bg-[#0A3F3D] text-white sm:mt-24" id="qanday">
        <div className={`${wrap} py-16 sm:py-20`}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <Reveal><h2 className="font-display text-[clamp(1.6rem,3.2vw,2.25rem)] font-bold leading-[1.1] tracking-[-0.02em]">{t('Qanday ishlaydi')}</h2></Reveal>
            <div className="flex rounded-xl bg-white/10 p-1" role="tablist" aria-label={t('Qanday ishlaydi')}>
              {[['student', t('Talaba uchun')], ['tutor', t('Repetitor uchun')]].map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={who === k} onClick={() => setWho(k)}
                  className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition ${who === k ? 'bg-white text-[#0A3F3D]' : 'text-[#CFE3E1] hover:text-white'}`}>{l}</button>
              ))}
            </div>
          </div>
          <AnimatePresence mode="wait">
            <motion.ol key={who} className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
              {steps.map((s, i) => (
                <li key={s.title} className="flex flex-col gap-2 rounded-2xl border border-white/15 p-6">
                  <span className="font-display text-3xl font-bold text-[#7FD6CF]">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="text-lg font-bold leading-tight">{s.title}</h3>
                  <p className="text-[15px] leading-relaxed text-[#CFE3E1]">{s.text}</p>
                </li>
              ))}
            </motion.ol>
          </AnimatePresence>
          <div className="mt-10">
            <Link to={who === 'student' ? '/tutors' : '/tutor'} className="btn bg-white px-6 text-base text-[#0A3F3D] hover:bg-brand-50">{who === 'student' ? t('Repetitor topish') : t("Repetitor bo'lish")}</Link>
          </div>
        </div>
      </section>

      {/* 6. Savol-javob */}
      <section className={`${wrap} pt-16 sm:pt-20`} id="savol">
        <Reveal><h2 className="h-section">{t("Ko'p beriladigan savollar")}</h2></Reveal>
        <Reveal delay={0.05} className="mt-8 max-w-3xl"><Accordion items={faq(meta)} /></Reveal>
      </section>

      {/* 7. Repetitor bo'lish */}
      <section className={`${wrap} pt-16 sm:pt-20`}>
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-brand-50 p-8 sm:p-12">
          <div className="max-w-2xl">
            <h2 className="font-display text-[clamp(1.5rem,3vw,2rem)] font-bold leading-tight text-slate-900">{t('Bilimingizni daromadga aylantiring')}</h2>
            <p className="mt-2 text-lg text-slate-700">{t("Yuqori kurs talabasimisiz? Repetitor bo'ling: jadvalni o'zingiz belgilaysiz, to'lov platforma orqali keladi.")}</p>
          </div>
          <Link to="/tutor" className="btn-primary px-6 text-base">{t("Repetitor bo'lish")}</Link>
        </div>
      </section>
    </>
  );
}
