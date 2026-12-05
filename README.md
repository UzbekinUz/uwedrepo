# UWEDRepo

UWED talabalari uchun repetitorlar, o'quv materiallari, nazoratlar kalendari va fan guruhlari platformasi.
Stek: **React (Vite) + Tailwind CSS · Node.js + Express · MongoDB (Mongoose)**.

Hisobot tahlili va kamchiliklar ro'yxati: [HISOBOT_TAHLILI.md](HISOBOT_TAHLILI.md)

## Ishga tushirish

```bash
npm run install:all     # root, server va client paketlari
npm run dev             # API: http://localhost:5000, sayt: http://localhost:5173
```

`server/.env` (namuna: `server/.env.example`). `MONGODB_URI` bo'sh bo'lsa, ma'lumotlar `server/.mongo-data` papkasida saqlanadigan lokal MongoDB ishga tushadi (o'rnatish shart emas, birinchi ishga tushishda mongod yuklab olinadi). Production uchun MongoDB Atlas havolasini kiriting va `JWT_SECRET` ni o'zgartiring.

Birinchi ishga tushganda demo ma'lumotlar yoziladi (fanlar, 4 repetitor, nazoratlar). To'liq qayta yozish: `npm run seed`.

| Rol | Email | Parol |
|-----|-------|-------|
| Admin | `admin@uwedrepo.uz` | `Admin12345` (`.env` da o'zgartiring) |
| Demo repetitor | `aziza@demo.uz` | `Demo12345` |

> Demo ma'lumotlar (nazorat sanalari, materiallar, repetitorlar) — namuna. Pilotdan oldin admin paneldan haqiqiylarini kiriting.

## Telegram orqali ro'yxatdan o'tish va kirish

Foydalanuvchi parol o'rniga Telegram bot orqali kirishadi: saytda «Telegram orqali kod olish» → bot ochiladi → **Start** → bot 6 xonali kod yuboradi → kod saytga kiritiladi. Telegram ismi, username va (ixtiyoriy, bot tugmasi orqali) telefon raqami akkauntga ulanadi.

1. Telegramda [@BotFather](https://t.me/BotFather) ga `/newbot` yuboring, nom va username bering, tokenni oling.
2. `server/.env` ga qo'shing: `TELEGRAM_BOT_TOKEN=123456:ABC...` va serverni qayta ishga tushiring. Server ishga tushganda `[telegram] bot ishlayapti: @...` yozuvi chiqadi.
3. Token bo'sh bo'lsa, sayt avtomatik email bilan ro'yxatdan o'tishga qaytadi. Admin va demo repetitorlar email/parol bilan kirishda davom etadi («Email bilan kirish»).

Bot long polling bilan ishlaydi (webhook va ochiq domen kerak emas). Bir vaqtda faqat bitta server nusxasi botni tinglashi mumkin. Kod 10 daqiqa amal qiladi, bir marta ishlatiladi, 5 ta noto'g'ri urinishdan keyin bloklanadi.

## Shaxsiy kabinet va fanni kuzatish

`/kabinet` — talabaning bosh paneli: yaqin nazoratlar, fanlar bo'yicha tayyorlik (har testdagi eng yaxshi natijaning o'rtachasi, yechilmagan test 0%), tugallanmagan yoki oxirgi test, xatolar soni, yozilgan darslar va kuzatilayotgan fanlar. Ma'lumot `GET /api/me/dashboard` dan keladi.

Fan kartasidagi ★ — fanni kuzatish (`PUT/DELETE /api/me/follows/:subjectId`, ko'pi bilan 30 ta). Kuzatilgan fanga material tasdiqlansa (yoki admin konspekt qo'shsa), Telegram bot kuzatuvchilarga bir marta xabar yuboradi (muallifning o'ziga emas). Admin «Sozlamalar»da Telegram eslatmalarini o'chirsa, bu xabarlar ham ketmaydi.

## Yo'riqnoma

Ishlatish bo'yicha oddiy tilda qo'llanma (sinash, joylashtirish, admin va kundalik ishlar): [YORIQNOMA.md](YORIQNOMA.md).

## Joylashtirish (Render)

Qadamma-qadam qo'llanma: [DEPLOY.md](DEPLOY.md). `render.yaml` Blueprint ham tayyor.

## Admin panel

`/admin` (faqat admin roli). 12 bo'lim: umumiy ko'rinish (pilotga tayyorlik ro'yxati, grafiklar, voronka), foydalanuvchilar (bloklash), repetitorlar (tasdiqlash yoki sabab bilan rad etish), bronlar (qo'lda to'lov), moliya (repetitorlarga hisob), sharhlar, kontent (fan, sana, material), Telegram e'lonlari, tadqiqot (so'rovnoma), sozlamalar (komissiya, chegirma, bekor qilish muddati, saytning yuqori xabari, parol), faoliyat jurnali va yo'riqnoma. Har bir bo'limning tepasida «bu bo'lim nima qiladi» izohi bor.

To'lov: talaba «To'lash» → Payme yoki Click. Hozir **sinov rejimi** (`PAYMENT_MODE=demo`): talaba saytning o'z to'lov sahifasidan o'tadi, pul yechilmaydi, bron «To'langan (sinov)» bo'ladi. Admin kerak bo'lsa «Bronlar» bo'limida «Qo'lda to'langan» belgilashi ham mumkin. Haqiqiy rejim — pastdagi «To'lov» bo'limida.

Havolalarga `?ref=nomi` qo'shsangiz (masalan `/?ref=0-9a-guruh`), tashrif manbasi (chat yoki kanal) adminda ko'rinadi.

## Testlar

```bash
cd server && npm test
```

Testlar vaqtinchalik (xotiradagi) bazada ishlaydi, sizning ma'lumotingizga tegmaydi. Kamchiliklar va ochiq masalalar: [KAMCHILIKLAR_HISOBOTI.md](KAMCHILIKLAR_HISOBOTI.md).


## Tillar (uz / ru / en)

Til almashtirgich sarlavhada. Matnlar `client/src/lib/dict.js` da: kalit — o'zbekcha matn, qiymat — `[ruscha, inglizcha]`; kodda `t('...')` ishlatiladi. Yangi matn qo'shsangiz, lug'atga ham yozing (yo'q bo'lsa, o'zbekcha ko'rinadi). Admin panel faqat o'zbekcha. Fan nomlari, repetitor tavsiflari va materiallar — foydalanuvchi kiritgan kontent, tarjima qilinmaydi.

## Tuzilma

```
server/src
  models/index.js     barcha Mongoose modellari
  routes/             auth, catalog (fan/nazorat/material), tutors, bookings, admin, public (so'rovnoma, tashrif), me (fanni kuzatish, shaxsiy kabinet)
  lib.js              bo'sh slotlar, narx/komissiya hisobi
  payments/           to'lov: config (rejim, kalitlar), index (checkout, to'lovni yakunlash), payme.js (Merchant API), click.js (Shop API)
client/src
  pages/              Home, Kabinet (shaxsiy kabinet), Subjects, Tutors, TutorDetail, Calendar, Materials, MyLessons, TutorDashboard, Admin, Survey
  components/         Layout, Cards, Follow (fanni kuzatish), PrefPicker, ui
```

## Asosiy qoidalar (serverda majburiy)

- Bron faqat repetitorning bo'sh slotiga; band vaqtga qayta bron — 409.
- To'lov faqat repetitor tasdiqlagach; baho faqat o'tgan darsdan keyin, bron bo'yicha 1 marta.
- Birinchi dars — `FIRST_LESSON_DISCOUNT`%; komissiya — `COMMISSION_PERCENT`%.
- To'langan darsni talaba 24 soatdan kam qolganda bekor qila olmaydi; repetitor rad etsa — to'lov qaytariladi.
- Telegram kontaktlari faqat tasdiqlangan bronda ko'rinadi.
- Yangi repetitor va materiallar admin tasdig'isiz ommaviy ko'rinmaydi.

## Premium obuna

Freemium: asosiy imkoniyatlar bepul, Premium — bir martalik to'lov (1 oy / semestr / yil), **avtomatik yechib olish yo'q**.
Premiumda: AI izohlari limiti yuqori, «Mening xatolarim» (`/mistakes`), konspektni PDF qilib saqlash, repetitor darslariga chegirma (platforma komissiyasidan, repetitor ulushi o'zgarmaydi; birinchi dars chegirmasi bilan qo'shilmaydi), Premium belgisi.
Bepul olish: bir martalik sinov (standart 7 kun) va tasdiqlangan material uchun mukofot (standart 7 kun). Admin istalgan foydalanuvchiga kun qo'sha oladi.
Narxlar, chegirma, limitlar — Admin → Sozlamalar → «Premium obuna». API: `GET /api/premium`, `POST /api/premium/checkout`, `POST /api/premium/trial`; to'lov Payme/Click orqali (pastda).

## To'lov (Payme, Click)

Oqim: bron → repetitor tasdiqlaydi → talaba «To'lash» (Payme yoki Click) → `POST /api/bookings/:id/checkout` to'lov yozuvini (`Payment`) ochib, to'lov sahifasi manzilini qaytaradi → to'lov tasdiqlansa bron «To'langan» bo'ladi va repetitorga xabar boradi.

- **Sinov rejimi** (standart, `PAYMENT_MODE` berilmagan yoki `demo`): manzil — saytning `/pay/:id` sahifasi. Unda «Sinov rejimi» belgisi turadi, karta ma'lumotlari so'ralmaydi, **haqiqiy pul yechilmaydi**; bron `paymentTest: true` bilan belgilanadi.
- **Haqiqiy rejim** (`PAYMENT_MODE=live`): talaba Payme (`checkout.paycom.uz`) yoki Click (`my.click.uz`) sahifasiga o'tadi, to'lov natijasi provayder serveridan keladi:
  - Payme Merchant API: `POST /api/payments/payme` (CheckPerformTransaction, CreateTransaction, PerformTransaction, CancelTransaction, CheckTransaction, GetStatement);
  - Click Shop API: `POST /api/payments/click/prepare` va `/api/payments/click/complete` (MD5 imzo bilan).

Haqiqiy rejimga o'tish:
1. YaTT yoki MChJ nomidan Payme Business va/yoki Click bilan merchant shartnomasi tuzing (bank hisob raqami kerak). Saytda ommaviy oferta, to'lov va qaytarish qoidalari bo'lishi talab qilinadi.
2. Admin panel → Sozlamalar → «Tizim holati»dagi manzillarni provayder kabinetiga kiriting.
3. Render → Environment: `PAYME_MERCHANT_ID`, `PAYME_KEY` (fiskal chek uchun `PAYME_MXIK`, `PAYME_PACKAGE_CODE`, `PAYME_VAT_PERCENT`), `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY` va `PAYMENT_MODE=live`. Payme sinov muhiti uchun: `PAYME_TEST=1` va `PAYME_TEST_KEY`.

Kalitlar faqat Render'da saqlanadi — repozitoriyga yoki chatga yozilmaydi. Haqiqiy rejimda kaliti kiritilmagan provayder talabaga ko'rinmaydi. To'langan bron bekor qilinsa, pul provayder kabinetidan qaytariladi (Payme o'zi `CancelTransaction` yuboradi va bron avtomatik bekor bo'ladi).
