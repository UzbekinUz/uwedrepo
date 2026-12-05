import { useState } from 'react';
import { useSeo } from '../lib/seo.js';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../context/App.jsx';
import PrefPicker from '../components/PrefPicker.jsx';
import { Hint } from '../components/Motion.jsx';
import { Empty, ErrorBox, PageTitle, Spinner, useFetch } from '../components/ui.jsx';
import { SubjectCard } from '../components/Cards.jsx';
import { qs } from '../api.js';
import { t } from '../lib/i18n.js';

export default function Subjects() {
  const { pref } = useApp();
  const [sp] = useSearchParams();
  const [q, setQ] = useState(() => sp.get('q') || ''); // bosh sahifadagi qidiruvdan kelishi mumkin
  useSeo("UWED fanlari: repetitor, material va testlar", "UWED talabalari uchun fanlar ro'yxati: har bir fan bo'yicha repetitorlar, o'quv materiallari, mashq testlari va nazorat sanalari.");
  const { data, loading, error } = useFetch(`/subjects${qs({ faculty: pref?.faculty, year: pref?.year, q })}`);

  return (
    <>
      <PageTitle title={t('Fanlar')} sub={t('Faqat tanlangan fakultet va kursga tegishli fanlar')} />
      <div className="mb-6 flex flex-wrap gap-3">
        <PrefPicker compact />
        <input className="input !w-auto min-w-[12rem] flex-1" placeholder={t("Fan nomi bo'yicha qidirish...")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Qidirish')} />
      </div>
      <Hint className="mb-8" title={t("Fanlar ro'yxati qanday tuziladi")}>
        <p>{t("Ro'yxat tanlagan fakultet va kursingizga qarab chiqadi. «Qo'shimcha» belgisi — hamma kurs uchun ochiq fanlar (masalan IELTS yoki Dasturlash).")}</p>
        <p>{t("Fan ichida repetitorlar, materiallar, nazorat sanalari va Telegram guruhi bor.")}</p>
        <p>{t("★ — fanni kuzatish: yangi material tasdiqlansa Telegram'da xabar keladi, fan shaxsiy kabinetingizda ko'rinadi.")}</p>
      </Hint>
      <ErrorBox error={error} />
      {loading ? <Spinner /> : !data?.length ? (
        <Empty>{t("Bu kurs uchun fanlar hali kiritilmagan. Admin panel orqali qo'shiladi.")}</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((s) => <SubjectCard key={s._id} s={s} big />)}
        </div>
      )}
    </>
  );
}
