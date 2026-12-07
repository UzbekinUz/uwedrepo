import { useState } from 'react';
import { useSeo } from '../lib/seo.js';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/App.jsx';
import { PinnedCard } from '../components/Pinned.jsx';
import PrefPicker from '../components/PrefPicker.jsx';
import { ExamRow, TutorCard } from '../components/Cards.jsx';
import { Accordion, Icon, IconBadge, Item, Reveal, Stagger, StarField } from '../components/Motion.jsx';
import { HeroBg, Spinner, Tabs, useFetch } from '../components/ui.jsx';
import { qs } from '../api.js';
import { t } from '../lib/i18n.js';

const wrap = 'mx-auto max-w-6xl px-4 sm:px-6';
const h2 = 'text-[clamp(1.75rem,4.2vw,3.25rem)] font-extrabold leading-[1.04] tracking-[-0.03em]';

// Matnlar funksiya ichida: til almashganda qayta hisoblanadi
const features = () => [
  { icon: 'book', to: '/subjects', title: t('Kursingizga moslangan fanlar'), text: t("Fakultet va kursingizni tanlaysiz — sayt faqat sizning fanlaringizni ko'rsatadi: Hisoblash, Ekonomika, Rus tili va boshqalar. Keraksiz narsa yo'q."), cta: t("Fanlarni ko'rish") },
  { icon: 'person', to: '/tutors', title: t('Repetitorlarni taqqoslash'), text: t("Yuqori kurs talabalari va tajribali o'qituvchilar. Narx, dars tili, format (onlayn yoki offlayn), reyting va bo'sh vaqtlarni yonma-yon ko'rib, o'zingizga mosini tanlaysiz."), cta: t('Repetitor topish') },
  { icon: 'calendar', to: '/calendar', title: t('Nazoratlar kalendari'), text: t("Oraliq va yakuniy nazorat sanalari hamda «necha kun qoldi» hisoblagichi. Sanadan fanga, fandan repetitorga bir bosishda o'tasiz."), cta: t("Kalendarni ochish") },
  { icon: 'file', to: '/materials', title: t("O'quv materiallari"), text: t("Konspekt, test, video va imtihon savollari fanlar bo'yicha bir joyda. O'zingiz ham material ulashishingiz mumkin — admin tekshirgach hamma ko'radi."), cta: t('Materiallarni ochish') },
  { icon: 'telegram', to: '/subjects', title: t('Fan guruhlari'), text: t("Har bir fan uchun Telegram muhokama guruhi: savol bering, kursdoshlar bilan birga tayyorlaning. Guruh havolasi fan sahifasida turadi."), cta: t('Guruhlarni topish') },
  { icon: 'star', to: '/tutors', title: t('Haqiqiy baho va sharhlar'), text: t("Sharhni faqat shu repetitordan dars olgan talaba qoldira oladi — soxta sharh bo'lmaydi. Reyting har yangi bahodan keyin yangilanadi."), cta: t('Reytinglarni ko\'rish') },
];

const advantages = (meta) => [
  { icon: 'tag', title: t('Narxlar ochiq'), text: t("Har bir repetitorning soatlik narxi oldindan ko'rinadi. Kelishib o'tirish ham, yashirin to'lov ham yo'q.") },
  { icon: 'percent', title: t('Birinchi darsga {n}% chegirma', { n: meta.firstLessonDiscount }), text: t("Platformada birinchi marta dars olsangiz, narxdan chegirma bron paytida avtomatik hisoblanadi.") },
  { icon: 'shield', title: t('Tekshirilgan repetitorlar'), text: t("Har bir anketani admin ko'rib chiqadi. Tasdiqlanmagan profil katalogda ko'rinmaydi.") },
  { icon: 'lock', title: t('Parolsiz, xavfsiz kirish'), text: t("Telegram bot orqali bir martalik kod bilan kirasiz: parol eslab yurish ham, email tasdiqlash ham shart emas.") },
  { icon: 'globe', title: t("O'zbek tilida"), text: t("Repetitorlarni dars tili (o'zbek, rus, ingliz) bo'yicha filtrlaysiz. Sayt interfeysi ham uch tilda.") },
  { icon: 'clock', title: t('Vaqtingizni tejaydi'), text: t("Tarqoq kanallarda qidirish o'rniga hammasi bir yo'lda: fan, repetitor, bo'sh vaqt, bron.") },
];

const compare = () => [
  [t("Narxni oldindan ko'rish"), false, true],
  [t("Sharhlar faqat dars olganlardan"), false, true],
  [t("Bo'sh vaqt jadvalda ko'rinadi"), false, true],
  [t('Repetitorni admin tekshiradi'), false, true],
  [t('Fakultet va kursga moslash'), false, true],
  [t("Dars to'lovi va bekor qilish qoidalari aniq"), false, true],
];

const stepsStudent = (meta) => [
  { icon: 'book', title: t('Fakultet va kursni tanlang'), text: t("Birinchi sahifada tanlaysiz, keyin tanlov eslab qolinadi va hamma sahifa shunga moslashadi.") },
  { icon: 'telegram', title: t("Telegram orqali ro'yxatdan o'ting"), text: t("Botda Start tugmasini bosasiz, bot kod beradi, kodni saytga kiritasiz. Parol shart emas.") },
  { icon: 'search', title: t('Repetitorni tanlang, vaqtni belgilang'), text: t("Narx va reytingni taqqoslaysiz, bo'sh soatlardan birini tanlab bron yuborasiz.") },
  { icon: 'check', title: t('Repetitor tasdiqlaydi'), text: t("Tasdiqdan keyin Telegram aloqasi ochiladi va «To'lash» tugmasi chiqadi.") },
  { icon: 'card', title: t("To'laysiz va dars o'tadi"), text: t("To'lov platforma ichida. Dars o'tgach repetitor «Dars o'tdi» deb belgilaydi. Hozir pilot rejim: haqiqiy pul yechilmaydi.") },
  { icon: 'star', title: t('Baho berasiz'), text: t("Faqat o'tgan darsga baho va sharh qoldirish mumkin: reyting shunday halol bo'lib qoladi.") },
];
const stepsTutor = (meta) => [
  { icon: 'file', title: t("Anketani to'ldirasiz"), text: t("Fanlar, soatlik narx, dars tili, format va haftalik bo'sh vaqtlaringizni kiritasiz.") },
  { icon: 'shield', title: t('Admin tasdiqlaydi'), text: t("Tekshiruvdan keyin katalogda ko'rinasiz. Anketani istalgan vaqt yangilashingiz mumkin.") },
  { icon: 'calendar', title: t('Bronlarni qabul qilasiz'), text: t("Talaba tanlagan vaqt sizga keladi: tasdiqlaysiz yoki rad etasiz. Band vaqtga ikkinchi bron tushmaydi.") },
  { icon: 'card', title: t('Dars berasiz va daromad olasiz'), text: t("Har bir to'lovdan platforma {n}% komissiya oladi, qolgani sizniki. Talaba uchun foydalanish bepul.", { n: meta.commission }) },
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

/* ---------- Bosh qism: "Orbita" ---------- */

// Fan chiplari va sayyoralarning orbitadagi joyi: markazdan siljish (px). xl — faqat keng ekranda.
const CHIP_SPOTS = [
  { x: -404, y: -147 }, { x: 404, y: -147 }, { x: -404, y: 147 }, { x: 404, y: 147 },
  { x: -467, y: 327, xl: true }, { x: 467, y: 327, xl: true },
];
const PLANETS = [
  { key: 'tutors', label: 'repetitor', x: 467, y: -318, size: 92 },
  { key: 'subjects', label: 'fan', x: -560, y: 0, size: 104 },
  { key: 'quizzes', label: 'test', x: 560, y: 0, size: 84 },
];
const at = ({ x, y }) => ({ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` });

/** Kurs tanlovi: ixcham "pill", bosilganda tanlash maydoni ochiladi */
function CoursePill() {
  const { pref, meta } = useApp();
  const [edit, setEdit] = useState(!pref);
  const faculty = meta?.faculties?.find((f) => f.key === pref?.faculty);
  if (edit || !pref) {
    return (
      <div className="w-full max-w-xl rounded-2xl bg-white/[0.06] p-4 text-left ring-1 ring-white/10">
        <div className="mb-2 text-sm font-medium text-slate-300">{t('Fakultet va kursingizni tanlang:')}</div>
        <div className="text-slate-900"><PrefPicker /></div>
        {pref && <button type="button" onClick={() => setEdit(false)} className="mt-3 text-sm font-semibold text-brand-300 hover:text-white">{t('Tayyor')}</button>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
      <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] px-3.5 py-2 text-sm font-medium text-brand-100 ring-1 ring-white/15">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brand-300" />{faculty ? t(faculty.name) : ''} · {t('{n}-kurs', { n: pref.year })}
      </span>
      <button type="button" onClick={() => setEdit(true)} className="text-sm font-semibold text-brand-300 hover:text-white">{t("O'zgartirish")}</button>
    </div>
  );
}

function SubjectChip({ s, spot, i }) {
  return (
    <div className={`absolute -translate-x-1/2 -translate-y-1/2 ${spot.xl ? 'hidden xl:block' : ''}`} style={at(spot)}>
      <Link to={`/subjects/${s._id}`} className={`${i % 2 ? 'orb-slow' : 'orb'} flex max-w-[11rem] items-center gap-2 whitespace-nowrap rounded-full bg-field/75 px-4 py-2.5 text-[15px] font-semibold text-brand-100 ring-1 ring-brand-300/35 backdrop-blur-sm transition hover:bg-brand-300/20 hover:text-white`}>
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-300" /><span className="truncate">{s.name}</span>
      </Link>
    </div>
  );
}

function Planet({ p, n, i }) {
  return (
    <div className="absolute hidden -translate-x-1/2 -translate-y-1/2 xl:block" style={at(p)}>
      <div className={`${i % 2 ? 'orb' : 'orb-slow'} flex flex-col items-center justify-center rounded-full text-field shadow-[0_0_40px_rgba(94,224,210,0.35)]`}
        style={{ width: p.size, height: p.size, background: 'radial-gradient(circle at 30% 30%, #5EE0D2, #0A7E7A 70%)' }}>
        <span className="font-extrabold leading-none" style={{ fontSize: Math.round(p.size / 3) }}>{n}</span>
        <span className="text-xs font-bold">{t(p.label)}</span>
      </div>
    </div>
  );
}

function OrbitHero({ subjects, stats }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const chips = (subjects || []).filter((s) => s.category !== 'extra').slice(0, CHIP_SPOTS.length);
  const nums = PLANETS.map((p) => [p, stats?.[p.key] || 0]).filter(([, n]) => n);
  const search = (e) => { e.preventDefault(); navigate(`/subjects${qs({ q: q.trim() })}`); };

  return (
    <section className="relative overflow-hidden bg-field text-white lg:min-h-[46rem]">
      <HeroBg />
      {/* Orbitalar (bezak) — faqat katta ekranda */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
        {[[600, 0.22], [860, 0.16], [1140, 0.1]].map(([d, o]) => (
          <div key={d} className="absolute left-1/2 top-1/2 rounded-full border" style={{ width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, borderColor: `rgba(94,224,210,${o})` }} />
        ))}
      </div>
      <div className="hidden lg:block">
        {chips.map((s, i) => <SubjectChip key={s._id} s={s} spot={CHIP_SPOTS[i]} i={i} />)}
        {nums.map(([p, n], i) => <Planet key={p.key} p={p} n={n} i={i} />)}
      </div>

      {/* Joylashuv tashqi blokda: framer-motion transform'i markazlashni buzmasin */}
      <div className="relative mx-auto max-w-2xl px-4 py-14 sm:py-20 lg:absolute lg:left-1/2 lg:top-1/2 lg:w-[38rem] lg:max-w-none lg:-translate-x-1/2 lg:-translate-y-1/2 lg:px-0 lg:py-0">
      <motion.div className="flex flex-col items-center gap-6 text-center"
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
        <CoursePill />
        <h1 className="text-[clamp(2.4rem,5.2vw,3.9rem)] font-extrabold leading-[1.02] tracking-[-0.035em]">
          {t('Bugun nimani')}<br /><span className="text-brand-300">{t("o'rganamiz?")}</span>
        </h1>
        <p className="max-w-lg text-lg leading-relaxed text-slate-300">{t("Kursingizdagi har bir fan atrofida — konspekt, mashq testi va repetitor. Fan nomini yozing yoki fanlaringizdan birini tanlang.")}</p>
        <form role="search" onSubmit={search} className="flex w-full items-center gap-2 rounded-full bg-white py-1.5 pl-5 pr-1.5 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
          <Icon name="search" size={22} className="shrink-0 text-slate-500" />
          <label htmlFor="hero-q" className="sr-only">{t('Qidirish')}</label>
          <input id="hero-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Fan nomi, masalan: Ekonomika')}
            className="h-12 min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400 sm:text-lg" />
          <button type="submit" className="btn-primary h-12 shrink-0 px-6 text-base">{t('Qidirish')}</button>
        </form>
        {/* Telefonda va o'rta ekranda: fanlar va raqamlar oddiy qatorda */}
        {chips.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2 lg:hidden">
            {chips.map((s) => <Link key={s._id} to={`/subjects/${s._id}`} className="rounded-full bg-white/[0.08] px-3.5 py-1.5 text-sm font-medium text-brand-100 ring-1 ring-white/15 hover:bg-white/15">{s.name}</Link>)}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/tutors" className="btn bg-brand-300 px-7 py-3 text-base text-slate-900 hover:bg-white">{t('Repetitor topish')}</Link>
          <Link to="/quizzes" className="btn bg-white/10 px-7 py-3 text-base text-white hover:bg-white/20">{t('Mashq testlari')}</Link>
        </div>
        {nums.length > 0 && (
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm text-slate-300 xl:hidden">
            {nums.map(([p, n]) => <span key={p.key}><b className="text-lg text-white">{n}</b> {t(p.label)}</span>)}
          </div>
        )}
      </motion.div>
      </div>
    </section>
  );
}

export default function Home() {
  const { pref, meta } = useApp();
  const filter = qs({ faculty: pref?.faculty, year: pref?.year });
  const exams = useFetch(`/exams${filter}`);
  const tutors = useFetch(`/tutors${filter}`);
  const subjects = useFetch(`/subjects${filter}`);
  const stats = useFetch('/stats');
  const quizzes = useFetch('/quizzes');
  const [who, setWho] = useState('student');
  useSeo("UWEDRepo: UWED talabalari uchun repetitor, material va testlar", "UWEDRepo: UWED talabalari uchun repetitorlar, o'quv materiallari, mashq testlari, nazorat sanalari kalendari va fan guruhlari bitta saytda.");
  const steps = who === 'student' ? stepsStudent(meta) : stepsTutor(meta);

  return (
    <>
      {/* 1. Bosh qism: qidiruv markazda, kurs fanlari orbitada */}
      <PinnedCard />
      <OrbitHero subjects={subjects.data} stats={stats.data} />

      {/* 3. Sayt nima qila oladi */}
      <section className={`${wrap} mt-24 sm:mt-32`} id="imkoniyatlar">
        <Reveal><h2 className={`${h2} max-w-3xl`}>{t('UWEDRepo sizga nimalarni beradi')}</h2></Reveal>
        <Reveal delay={0.05}><p className="mt-4 max-w-2xl text-lg text-slate-600">{t("Hammasi bitta akkauntda: fanlar, nazorat sanalari, repetitorlar, materiallar va testlar.")}</p></Reveal>
        <Stagger className="mt-12 grid gap-4 md:grid-cols-2">
          {features().map((f, i) => (
            <Item key={f.title}>
              <Link to={f.to} className="card-link group flex h-full gap-5 p-6 sm:p-8">
                <IconBadge name={f.icon} delay={i * 0.25} />
                <div>
                  <h3 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900">{f.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-slate-700">{f.text}</p>
                  <span className="mt-4 inline-block text-base font-semibold text-brand-700 transition group-hover:translate-x-1">{f.cta} →</span>
                </div>
              </Link>
            </Item>
          ))}
        </Stagger>
      </section>

      {/* 4. Yaqin nazoratlar */}
      <section className={`${wrap} mt-24 sm:mt-32`}>
        {/* Sana bo'lmasa bo'sh blok o'rniga mashq testlari ko'rsatiladi */}
        {exams.data?.length || !quizzes.data?.length ? (
          <>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
              <h2 className={h2}>{t('Yaqinlashayotgan nazoratlar')}</h2>
              <Link to="/calendar" className="text-base font-semibold text-brand-700 hover:underline">{t('Barchasi →')}</Link>
            </div>
            {exams.loading ? <Spinner /> : (
              <Stagger className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {exams.data?.slice(0, 4).map((e) => <Item key={e._id}><ExamRow e={e} /></Item>)}
                {!exams.data?.length && <div className="card p-8 text-base text-slate-600 md:col-span-2">{t('Hozircha nazorat sanalari kiritilmagan.')}</div>}
              </Stagger>
            )}
          </>
        ) : (
          <>
            <div className="mb-8">
              <h2 className={h2}>{t('Nazoratga tayyorlaning')}</h2>
              <p className="mt-3 max-w-2xl text-lg text-slate-600">{t("Mashq testini yeching: natija darhol chiqadi, xato qilgan savollaringiz izohi bilan ko'rinadi.")}</p>
            </div>
            <Stagger className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {quizzes.data.slice(0, 4).map((q) => (
                <Item key={q._id}>
                  <Link to={`/quizzes/${q._id}`} className="card-link group flex h-full items-center gap-5 p-6">
                    <IconBadge name="check" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-brand-700">{q.subject?.name} · {t('{n} ta savol', { n: q.count })}</div>
                      <div className="mt-1 text-lg font-bold leading-snug text-slate-900">{q.title}</div>
                    </div>
                    <span className="shrink-0 font-semibold text-brand-700 transition group-hover:translate-x-1">{t('Yechish →')}</span>
                  </Link>
                </Item>
              ))}
            </Stagger>
          </>
        )}
      </section>

      {/* 5. Qanday ishlaydi */}
      <section className="mt-24 bg-brand-100 sm:mt-32" id="qanday">
        <div className={`${wrap} py-16 sm:py-24`}>
          <Reveal><h2 className={`${h2} max-w-3xl`}>{t('Qanday ishlaydi')}</h2></Reveal>
          <div className="mt-8"><Tabs tabs={[['student', t('Talaba uchun')], ['tutor', t('Repetitor uchun')]]} value={who} onChange={setWho} /></div>
          <AnimatePresence mode="wait">
            <motion.ol key={who} className="grid gap-x-12 gap-y-10 md:grid-cols-2 lg:grid-cols-3" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
              {steps.map((s, i) => (
                <li key={s.title} className="flex gap-4">
                  <IconBadge name={s.icon} tone="light" delay={i * 0.2} />
                  <div>
                    <h3 className="text-xl font-bold leading-tight text-slate-900">{s.title}</h3>
                    <p className="mt-2 text-base leading-relaxed text-slate-700">{s.text}</p>
                  </div>
                </li>
              ))}
            </motion.ol>
          </AnimatePresence>
          <div className="mt-12">
            <Link to={who === 'student' ? '/register' : '/tutor'} className="btn-primary px-7 py-3 text-base">{who === 'student' ? t("Ro'yxatdan o'tish") : t("Repetitor bo'lish")}</Link>
          </div>
        </div>
      </section>

      {/* 6. Afzalliklar */}
      <section className="relative overflow-hidden bg-field text-white">
        <StarField opacity={0.06} />
        <div className={`${wrap} relative py-16 sm:py-24`}>
          <Reveal><h2 className={`${h2} max-w-3xl`}>{t('Nega aynan UWEDRepo')}</h2></Reveal>
          <Stagger className="mt-12 grid gap-x-10 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
            {advantages(meta).map((a, i) => (
              <Item key={a.title} className="flex gap-4">
                <IconBadge name={a.icon} tone="dark" delay={i * 0.2} />
                <div>
                  <h3 className="text-xl font-bold leading-tight">{a.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-slate-300">{a.text}</p>
                </div>
              </Item>
            ))}
          </Stagger>
        </div>
      </section>

      {/* 7. Taqqoslash */}
      <section className={`${wrap} mt-24 sm:mt-32`}>
        <Reveal><h2 className={`${h2} max-w-3xl`}>{t('Telegram kanallari bilan solishtiring')}</h2></Reveal>
        <Reveal delay={0.05} className="relative mt-10 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-base">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="p-4 font-semibold sm:p-5" />
                <th className="p-4 text-center font-semibold sm:p-5">{t('Tarqoq kanallar')}</th>
                <th className="bg-brand-600 p-4 text-center font-bold text-white sm:p-5">UWEDRepo</th>
              </tr>
            </thead>
            <tbody>
              {compare().map(([row, other, us]) => (
                <tr key={row} className="even:bg-slate-50">
                  <td className="p-4 font-medium text-slate-900 sm:p-5">{row}</td>
                  <td className="p-4 text-center sm:p-5"><span className="inline-flex text-slate-400"><Icon name={other ? 'check' : 'cross'} size={24} /></span><span className="sr-only">{other ? t('Ha') : t("Yo'q")}</span></td>
                  <td className="p-4 text-center sm:p-5"><span className="inline-flex text-brand-600"><Icon name={us ? 'check' : 'cross'} size={26} /></span><span className="sr-only">{us ? t('Ha') : t("Yo'q")}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
      </section>

      {/* 8. Repetitorlar */}
      <section className={`${wrap} mt-24 sm:mt-32`}>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <h2 className={h2}>{t('Tavsiya etilgan repetitorlar')}</h2>
          <Link to="/tutors" className="text-base font-semibold text-brand-700 hover:underline">{t('Barchasi →')}</Link>
        </div>
        {tutors.loading ? <Spinner /> : (
          <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tutors.data?.slice(0, 3).map((x) => <Item key={x._id}><motion.div whileHover={{ y: -6 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} className="h-full"><TutorCard t={x} /></motion.div></Item>)}
            {!tutors.data?.length && <div className="card p-8 text-base text-slate-600 sm:col-span-3">{t("Bu kurs uchun repetitorlar hali yo'q.")} <Link to="/tutor" className="font-semibold text-brand-700 underline">{t("Birinchi bo'ling!")}</Link></div>}
          </Stagger>
        )}
      </section>

      {/* 9. Savol-javob */}
      <section className={`${wrap} mt-24 sm:mt-32`} id="savol">
        <Reveal><h2 className={`${h2} max-w-3xl`}>{t('Ko\'p beriladigan savollar')}</h2></Reveal>
        <Reveal delay={0.05} className="mt-10 max-w-3xl"><Accordion items={faq(meta)} /></Reveal>
      </section>

      {/* 10. Chaqiruv */}
      <section className={`${wrap} mt-24 sm:mt-32`}>
        <div className="relative overflow-hidden bg-field px-6 py-14 text-white sm:px-14 sm:py-20">
          <StarField opacity={0.08} />
          <Reveal className="relative">
            <h2 className="max-w-4xl text-[clamp(1.6rem,5vw,3.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em]">{t("Bilimingizni daromadga aylantiring")}</h2>
            <p className="mt-5 max-w-xl text-lg text-slate-300">{t("Yuqori kurs talabasimisiz? Repetitor bo'ling: jadvalni o'zingiz belgilaysiz, to'lov platforma orqali keladi.")}</p>
            <Link to="/tutor" className="btn mt-8 bg-brand-300 px-7 py-3 text-base text-slate-900 hover:bg-white">{t("Repetitor bo'lish")}</Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
