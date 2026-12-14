# Navbatuz: Telegram orqali onlayn bron (MVP)

Toshkentdagi xizmat bizneslari (sartaroshxona, go'zallik saloni, tirnoq studiyasi, massaj va h.k.) uchun onlayn bron tizimi.
Mijoz Telegram bot va Mini App orqali 1 daqiqada yoziladi. Biznes egasi bronlarni veb-panelda boshqaradi.
Usta yangi bronlar va kunlik ro'yxatni botda oladi.

## Nimalar bor

| Qism | Imkoniyatlar |
| --- | --- |
| **Mijoz boti** | `t.me/<bot>?start=<biznes>` havolasi, til (uz/ru), shaxsiy ma'lumotlarga rozilik, telefon raqam, «Mening bronlarim», eslatmalar (1 soat oldin; sozlamada yoqilsa 24 soat oldin ham), «Kelaman / Bekor qilish» tugmalari, `/delete_me` |
| **Mini App** | Xizmat → usta (yoki «Farqi yo'q») → kun va vaqt → tasdiqlash. Bronlarim, bekor qilish, ko'chirish. Telegram'ning qorong'i mavzusiga moslashadi |
| **Biznes paneli** (`/panel`) | Telegram kod yoki SMS orqali kirish. «Bugun» jadvali (ustalar ustunlari), qo'lda bron, Keldi/Kelmadi, ko'chirish va bekor qilish. Xizmatlar, xodimlar, ish grafigi, dam olish kunlari. Bron havolasi va QR-kod, bron qoidalari, administrator taklif qilish, statistika |
| **Usta** | Taklif havolasi orqali botga ulanadi. Yangi, bekor qilingan va ko'chirilgan bronlar haqida xabar oladi. Har kuni 08:00 da kunlik ro'yxat, `/day` buyrug'i |
| **Super-admin** | Bizneslar ro'yxati, bloklash va faollashtirish (`/api/super`) |

Bir vaqtga ikki marta bron qilinmaydi. Buni `slotlocks` kolleksiyasidagi noyob indeks (15 daqiqalik bo'laklar) va MongoDB tranzaksiyalari ta'minlaydi.
Band vaqtga urinilganda mijozga eng yaqin 3 ta bo'sh vaqt taklif qilinadi.

## Tuzilma

```
server/   Node 22, Express, Mongoose: API, bot, eslatmalar navbati
  src/slots.js      bo'sh vaqtlarni hisoblash
  src/bookings.js   bron yaratish, bekor qilish, ko'chirish (tranzaksiyada)
  src/bot.js        Telegram bot
  src/notify.js     xabarlar navbati, eslatmalar, kunlik ro'yxat
  test/             25 ta test (xotiradagi MongoDB va soxta Telegram API bilan)
client/   React 18, Vite, Tailwind: Mini App (/app) va biznes paneli (/panel)
```

Vaqt bazada UTC'da saqlanadi va Toshkent vaqtida (UTC+5) ko'rsatiladi.

## Lokal ishga tushirish

Talab: **Node.js 22+**.

```bash
npm run install:all
cp server/.env.example server/.env
npm run seed      # "demo-barber" demo biznesi: 3 xizmat, 2 usta
npm run dev       # server: http://localhost:5000, klient: http://localhost:5173
```

`MONGODB_URI` bo'sh bo'lsa, `server/.mongo-data` papkasida lokal MongoDB (replica set) ishga tushadi.
Birinchi ishga tushishda `mongodb-memory-server` MongoDB'ni yuklab oladi (~100 MB).
O'zingizning MongoDB'ingizni ishlatsangiz, u replica set bo'lishi shart, chunki bronlar tranzaksiyada yoziladi.

**Mini App'ni brauzerda sinash** (Telegram'siz, `DEV_AUTH=1` bilan):
http://localhost:5173/app?b=demo-barber&dev_user=555. `dev_user` soxta Telegram ID; har xil raqam har xil mijozni bildiradi.

**Panelga kirish (lokal):**

```bash
cd server && SEED_OWNER_TELEGRAM_ID=100 SEED_OWNER_PHONE=+998901112233 npm run seed
```

So'ng http://localhost:5173/panel → «SMS kod» → `+998 90 111 22 33`. Kod server logida chiqadi (`[sms] ... kirish kodi 123456`).

## Testlar

```bash
npm test
```

25 ta test o'tadi. Ular quyidagilarni tekshiradi:

- slot hisoblash: ish vaqti, tanaffus, bufer, dam olish kunlari;
- bitta slotga 5 mijoz bir vaqtda yozilsa, faqat 1 tasi o'tishi (qolganlariga 3 ta yaqin vaqt taklif qilinadi);
- «Farqi yo'q» tanlovi va bekor qilish muddati;
- ko'chirish;
- Telegram va SMS orqali kirish;
- bizneslar orasidagi ajratish (biri boshqasining ma'lumotini ko'rmaydi);
- bot onboarding, eslatma tugmalari, kunlik ro'yxat, webhook va super-admin.

Testlar haqiqiy Telegram'ga ulanmaydi.

## Telegram bot sozlash

1. [@BotFather](https://t.me/BotFather) → `/newbot` → tokenni `server/.env` dagi `TELEGRAM_BOT_TOKEN` ga yozing.
2. `npm run dev` bilan bot **long polling** rejimida ishlaydi. Unga `/start demo-barber` yozib ko'ring.
3. Mini App tugmalari **faqat https** manzil bilan chiqadi. Lokalda tunnel kerak:
   ```bash
   npm run build && npm start                     # server yig'ilgan klientni o'zi beradi (5000-port)
   cloudflared tunnel --url http://localhost:5000 # yoki ngrok http 5000
   ```
   Tunnel bergan `https://...` manzilni `PUBLIC_URL` ga yozib, serverni qayta ishga tushiring.
   BotFather'da Mini App uchun alohida sozlash shart emas: tugmalar `web_app` turidagi oddiy tugmalar.
4. Production'da (`NODE_ENV=production` va https `PUBLIC_URL`) server ishga tushganda **webhook**ni o'zi o'rnatadi.
   Webhook maxfiy sarlavha bilan himoyalangan.

Biznes egasi botda «Biznes qo'shish» orqali (4 savol) yoki panelda biznes yaratadi.
Mijozlarga beriladigan havola: `https://t.me/<bot>?start=<slug>` (panel → Sozlamalar, QR-kod bilan).

## Deploy (Render + MongoDB Atlas)

1. **MongoDB Atlas**: bepul (Free/M0) klaster yarating, AWS Frankfurt (`eu-central-1`).
   - Database Access: foydalanuvchi va kuchli parol.
   - Network Access: boshida `0.0.0.0/0`. Render servisi yaratilgach, uning chiquvchi IP'lari bilan almashtiring
     (Render → servis → Connect → Outbound).
   - Connect → Drivers: `mongodb+srv://...` satrini oling, parolni qo'ying, `/` dan keyin baza nomini yozing: `.../navbatuz?retryWrites=true&w=majority`.
2. **Render**: ikki yo'ldan biri.
   - **Blueprint** (Render GitHub orqali repozitoriyni ko'rsa): New → Blueprint → repozitoriy va branch.
     `render.yaml` hamma sozlamani o'zi to'ldiradi, faqat maxfiy qiymatlarni kiritasiz.
   - **Web Service** (repozitoriy public bo'lsa, GitHub ulamasdan): New → Web Service → Public Git Repository.
     Region `Frankfurt`, Runtime `Node`, Instance type `Starter`, Health Check Path `/api/health`.
     Build va Start buyruqlari `render.yaml` dagidek. Bu yo'lda push'dan keyin avtomatik deploy bo'lmaydi:
     «Manual Deploy → Deploy latest commit» bosiladi.
3. O'zgaruvchilarni to'ldiring:

| O'zgaruvchi | Majburiy | Izoh |
| --- | --- | --- |
| `NODE_ENV` | ha | `production` |
| `NODE_VERSION` | ha | `22` |
| `MONGODB_URI` | ha | Atlas ulanish satri |
| `JWT_SECRET` | ha | Blueprint o'zi yaratadi. Qo'lda bo'lsa, Render'dagi «Generate» tugmasi |
| `TELEGRAM_BOT_TOKEN` | ha | BotFather tokeni |
| `SUPERADMIN_TELEGRAM_IDS` | tavsiya | Platforma egalari Telegram ID lari, vergul bilan (ID ni @userinfobot aytadi) |
| `PUBLIC_URL` | yo'q | O'z domeningiz (`https://...`). Bo'sh bo'lsa Render manzili olinadi |
| `SMS_PROVIDER` | yo'q | `eskiz` bo'lsa, panelga SMS orqali ham kirish mumkin. Bo'sh bo'lsa faqat Telegram kod bilan kiriladi |
| `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `ESKIZ_FROM` | `eskiz` bo'lsa | Eskiz.uz hisobi. SMS matni Eskiz'da oldindan tasdiqlanishi kerak |

**Free tarif yaramaydi**: 15 daqiqa so'rovsiz qolsa servis uxlaydi, shunda eslatmalar va kunlik ro'yxat yuborilmaydi,
bot esa birinchi xabarga kech javob beradi. Kamida Starter kerak.

Server bitta jarayonda ishlaydi: API, bot webhook, har daqiqalik eslatmalar navbati va yig'ilgan klient.
Shuning uchun Render'da **bitta instans** qoldiring. Bir nechta instansda eslatmalar navbatini alohida worker'ga ajratish kerak bo'ladi.
Yangi versiya chiqqanda eski jarayon SIGTERM olib, boshlangan so'rovlarni tugatib to'xtaydi.

**Deploydan keyin tekshirish:**

1. `https://<servis>.onrender.com/api/health` → `{"ok":true}`.
2. Render logida `[telegram] bot ishlayapti: @... (webhook)` qatori.
3. Botga `/start` yozing va «Biznes qo'shish» orqali biznes yarating.
4. Super-admin sifatida panelga kirib, `https://<servis>.onrender.com/api/super/ip` ni oching.
   `ip` sizning haqiqiy IP manzilingiz bo'lishi kerak. Proksi manzili chiqsa, rate limit hamma uchun umumiy bo'lib qoladi,
   `trust proxy` sozlamasini to'g'rilash kerak.

## Muhim qarorlar

- **Bron darhol tasdiqlanadi.** Biznes tasdiqlashi kutilmaydi.
- **Telefon raqam majburiy.** Mijoz birinchi bronda Telegram orqali raqamini ulashadi.
- **Bekor qilish muddati** (standart 2 soat) o'tgach mijoz bekor qila olmaydi va biznes telefoni ko'rsatiladi.
  Istisno: eslatmadagi «Bekor qilish» tugmasi. U kech bekor qilishga ruxsat beradi va bronni «kech bekor qilingan» deb belgilaydi.
- **Kun oxirida belgilanmagan bronlar «Keldi»** hisoblanadi (avtomatik).
- **Administrator mijozni ish vaqtidan tashqariga ham yoza oladi.** Mijozlar esa faqat bo'sh slotlarni ko'radi.
- **Panel faqat o'zbek tilida.** Bot va Mini App o'zbek va rus tillarida.
- **Logotip va usta rasmi havola (https) sifatida kiritiladi.** Fayl yuklash keyingi bosqichda qo'shiladi.
- **Maxfiylik siyosati** (`/privacy`) qoralama holatida. Uni yurist ko'rib chiqishi kerak.

## Keyingi bosqich (yo'l xaritasining 5–8-haftalari)

- To'lov va obuna (Payme/Click).
- Mijozlar bazasi eksporti va kengaytirilgan statistika.
- Rasm yuklash.
- Panelni rus tiliga tarjima qilish.
- Qora ro'yxat qoidalari.
- Kutish ro'yxati.
- Haqiqiy Telegram va Eskiz bilan yakuniy sinov.
