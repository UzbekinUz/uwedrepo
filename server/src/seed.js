// Lokal sinov uchun demo biznes: `npm run seed`. Productionda ishlatilmaydi.
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { Business, Member, Service, Staff, User } from './models/index.js';

if (config.isProd) {
  console.error("seed productionda ishlatilmaydi");
  process.exit(1);
}

await connectDb();
const slug = 'demo-barber';
let biz = await Business.findOne({ slug });
if (biz) {
  console.log(`[seed] "${slug}" allaqachon bor`);
} else {
  biz = await Business.create({ slug, name: 'Demo Barber', category: 'barbershop', address: "Toshkent, Amir Temur ko'chasi 1", landmark: 'Metro yonida', phone: '+998901234567' });
  const services = await Service.insertMany([
    { business: biz._id, nameUz: 'Soch olish', nameRu: 'Стрижка', category: 'Soch', durationMin: 45, bufferMin: 15, price: 80000 },
    { business: biz._id, nameUz: 'Soqol olish', nameRu: 'Бритьё бороды', category: 'Soqol', durationMin: 30, bufferMin: 0, price: 50000 },
    { business: biz._id, nameUz: 'Soch + soqol', nameRu: 'Стрижка + борода', category: 'Soch', durationMin: 75, bufferMin: 15, price: 120000 },
  ]);
  const ids = services.map((s) => s._id);
  const week = (from, to) => [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, from, to, breaks: [{ from: '13:00', to: '14:00' }] }));
  await Staff.insertMany([
    { business: biz._id, name: 'Aziz', services: ids, workingHours: week('09:00', '20:00'), sort: 1 },
    { business: biz._id, name: 'Jasur', services: ids.slice(0, 2), workingHours: week('10:00', '21:00'), sort: 2 },
  ]);
  console.log(`[seed] demo biznes yaratildi: ${slug}`);
}
// Ega: SEED_OWNER_TELEGRAM_ID berilsa, shu Telegram akkaunt demo biznes egasi bo'ladi (panelga Telegram orqali kiradi)
const ownerTg = process.env.SEED_OWNER_TELEGRAM_ID;
if (ownerTg) {
  // SEED_OWNER_PHONE berilsa, panelga SMS kod bilan ham kirish mumkin (lokalda kod server logiga yoziladi)
  const phone = process.env.SEED_OWNER_PHONE;
  const u = await User.findOneAndUpdate(
    { telegramId: ownerTg },
    { $setOnInsert: { telegramId: ownerTg, lang: 'uz', firstName: 'Demo', lastName: 'Ega' }, ...(phone && { $set: { phone } }) },
    { upsert: true, returnDocument: 'after' }
  );
  await Member.updateOne({ business: biz._id, user: u._id }, { $set: { role: 'owner' } }, { upsert: true });
  console.log(`[seed] ega: telegram ${ownerTg}`);
}
await disconnectDb();
