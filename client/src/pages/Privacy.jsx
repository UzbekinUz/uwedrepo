import { Link } from 'react-router-dom';

// QORALAMA: ishga tushirishdan oldin yurist bilan ko'rib chiqing (shaxsiy ma'lumotlar qonuni 2026-yilda o'zgargan)
export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10 leading-relaxed text-ink">
      <Link to="/" className="text-sm text-navy underline">← Navbatuz</Link>
      <h1 className="mt-4 text-2xl font-bold">Maxfiylik siyosati</h1>
      <p className="mt-2 text-sm text-muted">Политика конфиденциальности — ниже на русском.</p>

      <h2 className="mt-6 font-semibold">Qanday ma'lumot saqlanadi</h2>
      <p className="mt-2">Telegram ismingiz va username, siz ulashgan telefon raqamingiz, tanlagan tilingiz va bronlaringiz (biznes, xizmat, usta, vaqt, holat).</p>
      <h2 className="mt-6 font-semibold">Nima uchun</h2>
      <p className="mt-2">Bronni yaratish, sizga va biznesga xabar va eslatma yuborish. Ma'lumotlaringizni faqat siz yozilgan biznes ko'radi. Biz ularni sotmaymiz va reklama uchun ishlatmaymiz.</p>
      <h2 className="mt-6 font-semibold">Qayerda saqlanadi</h2>
      <p className="mt-2">Serverlar Germaniyada (Frankfurt) joylashgan — O'zbekiston himoyasi yetarli deb tan olgan davlatlar ro'yxatida.</p>
      <h2 className="mt-6 font-semibold">O'chirish</h2>
      <p className="mt-2">Botda /delete_me buyrug'ini yuboring: ismingiz, telefoningiz va bronlar tarixidagi shaxsiy ma'lumotlaringiz o'chiriladi, kelgusi bronlar bekor qilinadi.</p>

      <hr className="my-8 border-line" />
      <h2 className="font-semibold">Какие данные хранятся</h2>
      <p className="mt-2">Имя и username в Telegram, номер телефона (если вы им поделились), язык и ваши записи (бизнес, услуга, мастер, время, статус).</p>
      <h2 className="mt-6 font-semibold">Зачем</h2>
      <p className="mt-2">Чтобы создать запись и отправить вам и бизнесу уведомления и напоминания. Ваши данные видит только бизнес, в который вы записались. Мы не продаём их и не используем для рекламы.</p>
      <h2 className="mt-6 font-semibold">Удаление</h2>
      <p className="mt-2">Отправьте боту команду /delete_me: имя, телефон и личные данные в истории записей будут удалены, будущие записи — отменены.</p>
    </main>
  );
}
