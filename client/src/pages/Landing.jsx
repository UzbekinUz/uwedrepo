import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <div className="min-h-[100dvh] bg-white text-ink">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <span className="flex items-center gap-2 text-lg font-bold text-navy">
          <img src="/favicon.svg" alt="" width="28" height="28" /> Navbatuz
        </span>
        <Link to="/panel" className="flex min-h-[44px] items-center rounded-xl px-4 font-semibold text-navy hover:bg-navy-50">
          Panelga kirish
        </Link>
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-10 sm:pt-20">
        <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Telegram ichidagi eng oddiy bron</h1>
        <p className="mt-4 max-w-xl text-lg text-muted">
          Sartaroshxona, salon yoki klinikangiz uchun onlayn navbat 15 daqiqada ishga tushadi. Mijoz hech narsa o'rnatmaydi: havolani bosadi va bir daqiqada yoziladi. O'zbek va rus tillarida.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/panel" className="flex min-h-[52px] items-center rounded-xl bg-navy px-6 text-[17px] font-semibold text-white hover:bg-navy-600">
            Biznesni ulash
          </Link>
        </div>
        <section className="mt-16 grid gap-4 sm:grid-cols-3">
          {[
            ['Mijoz uchun', "Havola → xizmat → usta → vaqt. Faqat bo'sh vaqtlar ko'rinadi, 1 soat oldin eslatma keladi."],
            ['Usta uchun', "Har yangi, bekor qilingan va ko'chirilgan bron haqida botda xabar va har kuni ertalab kun tartibi."],
            ['Ega uchun', "Bugungi kalendar, qo'lda bron, «Keldi / Kelmadi» belgisi va oddiy statistika — telefoningizda."],
          ].map(([h, p]) => (
            <div key={h} className="rounded-2xl bg-surface p-5">
              <h2 className="font-semibold text-navy">{h}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{p}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="mx-auto max-w-5xl px-5 pb-8 text-sm text-muted">
        <Link to="/privacy" className="underline">Maxfiylik siyosati</Link>
      </footer>
    </div>
  );
}
