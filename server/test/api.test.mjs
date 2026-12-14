// `npm test` — xotiradagi MongoDB replica set'da butun API, bot va bildirishnomalarni tekshiradi
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { BOT_TOKEN, clearCalls, client, initData, lastTo, press, say, sentTo, setup, teardown, tgCalls } from './helpers.mjs';

let base, M, time, fx = {};
const D1 = () => time.addDays(time.todayStr(), 1);
const D2 = () => time.addDays(time.todayStr(), 2);
const D3 = () => time.addDays(time.todayStr(), 3);
const at = (date, hhmm) => time.fromLocal(date, time.toMin(hhmm)).toISOString();
const tgUser = (id, extra = {}) => ({ id, first_name: `User${id}`, language_code: 'uz', ...extra });
const cookieFor = (user) => `nb_session=${jwt.sign({ uid: String(user._id) }, 'test-secret', { expiresIn: '1d' })}`;
const ready = (id, phone) => M.User.create({ telegramId: String(id), firstName: `Mijoz${id}`, lang: 'uz', consentAt: new Date(), phone: phone || `+99890${String(id).padStart(7, '0')}` });

before(async () => {
  base = await setup();
  M = await import('../src/models/index.js');
  time = await import('../src/time.js');
  const week = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, from: '09:00', to: '21:00', breaks: [{ from: '13:00', to: '14:00' }] }));
  fx.owner = await M.User.create({ telegramId: '100', firstName: 'Ega', lang: 'uz', consentAt: new Date() });
  fx.ownerB = await M.User.create({ telegramId: '200', firstName: 'EgaB', lang: 'uz', consentAt: new Date() });
  fx.biz = await M.Business.create({ slug: 'barber-a', name: 'Barber A', category: 'barbershop', phone: '+998711112233', address: 'Chilonzor 1', owner: fx.owner._id });
  fx.bizB = await M.Business.create({ slug: 'barber-b', name: 'Barber B', owner: fx.ownerB._id });
  await M.Member.create({ business: fx.biz._id, user: fx.owner._id, role: 'owner' });
  await M.Member.create({ business: fx.bizB._id, user: fx.ownerB._id, role: 'owner' });
  fx.haircut = await M.Service.create({ business: fx.biz._id, nameUz: 'Soch olish', nameRu: 'Стрижка', durationMin: 45, bufferMin: 15, price: 80000 });
  fx.beard = await M.Service.create({ business: fx.biz._id, nameUz: 'Soqol', nameRu: 'Борода', durationMin: 30, bufferMin: 10, price: 50000 });
  fx.svcB = await M.Service.create({ business: fx.bizB._id, nameUz: 'B xizmat', durationMin: 30, price: 1 });
  fx.aziz = await M.Staff.create({ business: fx.biz._id, name: 'Aziz', services: [fx.haircut._id, fx.beard._id], workingHours: week, sort: 1 });
  fx.jasur = await M.Staff.create({ business: fx.biz._id, name: 'Jasur', services: [fx.haircut._id, fx.beard._id], workingHours: week, sort: 2 });
  fx.staffB = await M.Staff.create({ business: fx.bizB._id, name: 'B usta', services: [fx.svcB._id], workingHours: week });
  fx.ownerApi = client(base, { cookie: cookieFor(fx.owner) });
});
after(teardown);

const A = (p = '') => `/admin/b/${fx.biz._id}${p}`;

test('Mini App initData imzosi tekshiriladi', async () => {
  const { verifyInitData } = await import('../src/middleware/auth.js');
  const good = initData(tgUser(1));
  assert.equal(verifyInitData(good, BOT_TOKEN).user.id, 1);
  assert.equal(verifyInitData(good.replace('User1', 'User2'), BOT_TOKEN), null); // o'zgartirilgan
  assert.equal(verifyInitData(good, 'OTHER:TOKEN'), null); // boshqa bot
  assert.equal(verifyInitData(initData(tgUser(1), { authDate: Math.floor(Date.now() / 1000) - 2 * 86400 }), BOT_TOKEN), null); // eskirgan
  assert.equal((await client(base).get('/app/me')).s, 401);
});

test("ochiq biznes sahifasi, 14 kunlik kalendar va bo'sh slotlar", async () => {
  const api = client(base);
  // Mini App Telegram Web iframe'ida ochilishi uchun: X-Frame-Options yo'q, CSP frame-ancestors bor
  const h = (await fetch(base + '/health')).headers;
  assert.equal(h.get('x-frame-options'), null);
  assert.match(h.get('content-security-policy'), /frame-ancestors 'self' https:\/\/web\.telegram\.org/);
  const r = await api.get('/public/b/barber-a');
  assert.equal(r.s, 200);
  assert.equal(r.j.business.name, 'Barber A');
  assert.equal(r.j.services.length, 2);
  assert.deepEqual(r.j.staff.map((s) => s.name), ['Aziz', 'Jasur']);
  assert.equal((await api.get('/public/b/yoq-biznes')).s, 404);
  const av = await api.get(`/public/b/barber-a/availability?service=${fx.haircut._id}`);
  assert.equal(av.j.days.length, 14);
  assert.equal(av.j.days[0].date, time.todayStr());
  const s = await api.get(`/public/b/barber-a/slots?service=${fx.haircut._id}&staff=${fx.aziz._id}&date=${D1()}`);
  assert.equal(s.j.slots[0].time, '09:00');
  assert.ok(!s.j.slots.some((x) => x.time === '12:15')); // 12:15 + 60 tushlikka kiradi
  assert.equal(s.j.slots.at(-1).time, '20:00');
  assert.equal((await api.get(`/public/b/barber-a/slots?service=${fx.svcB._id}&date=${D1()}`)).s, 404); // boshqa biznes xizmati
  assert.equal((await api.get(`/public/b/barber-a/slots?service=${fx.haircut._id}&date=${time.addDays(time.todayStr(), 20)}`)).j.slots.length, 0);
});

test('mijoz broni: avval rozilik va telefon, keyin bron; slotlocks yoziladi', async () => {
  const u = tgUser(501);
  const api = client(base, { tgUser: u });
  const body = { slug: 'barber-a', service: String(fx.haircut._id), staff: String(fx.aziz._id), startsAt: at(D1(), '09:00') };
  let r = await api.post('/app/bookings', body);
  assert.equal(r.s, 428);
  assert.equal(r.j.code, 'need_consent');
  await api.post('/app/consent');
  r = await api.post('/app/bookings', body);
  assert.equal(r.j.code, 'need_phone');
  await say(u, '', { contact: { user_id: 501, phone_number: '998901234501' } });
  r = await api.post('/app/bookings', body);
  assert.equal(r.s, 201, JSON.stringify(r.j));
  assert.equal(r.j.booking.staff.name, 'Aziz');
  assert.equal(r.j.booking.canChange, true);
  const b = await M.Booking.findById(r.j.booking.id);
  assert.equal((b.blockedUntil - b.startsAt) / 60e3, 60);
  assert.equal(await M.SlotLock.countDocuments({ booking: b._id }), 4);
  const c = await M.Client.findById(b.client);
  assert.equal(c.phone, '+998901234501');
  fx.b501 = r.j.booking.id;
});

test('bir slotni 5 mijoz bir vaqtda bosadi: faqat bittasi yutadi, qolganlariga 3 ta yaqin slot', async () => {
  const ids = [511, 512, 513, 514, 515];
  for (const id of ids) await ready(id);
  const startsAt = at(D1(), '15:00');
  const res = await Promise.all(ids.map((id) => client(base, { tgUser: tgUser(id) }).post('/app/bookings', { slug: 'barber-a', service: String(fx.haircut._id), staff: String(fx.aziz._id), startsAt })));
  assert.deepEqual(res.map((r) => r.s).sort(), [201, 409, 409, 409, 409]);
  const lost = res.find((r) => r.s === 409).j;
  assert.equal(lost.code, 'slot_taken');
  assert.equal(lost.alternatives.length, 3);
  assert.ok(lost.alternatives.every((a) => a.start !== startsAt));
  assert.equal(await M.Booking.countDocuments({ staff: fx.aziz._id, startsAt: new Date(startsAt) }), 1);
});

test('"Farqi yo\'q": ikki usta — ikki bron eng kam band ustaga, uchinchisi band', async () => {
  for (const id of [521, 522, 523]) await ready(id);
  const startsAt = at(D1(), '16:00');
  const res = await Promise.all([521, 522, 523].map((id) => client(base, { tgUser: tgUser(id) }).post('/app/bookings', { slug: 'barber-a', service: String(fx.beard._id), staff: 'any', startsAt })));
  const ok = res.filter((r) => r.s === 201);
  assert.equal(ok.length, 2);
  assert.deepEqual(ok.map((r) => r.j.booking.staff.name).sort(), ['Aziz', 'Jasur']);
  assert.equal(res.filter((r) => r.s === 409).length, 1);
  // Bo'sh vaqtda "Farqi yo'q" eng kam band ustani tanlaydi: ertaga Aziz bandroq
  await ready(524);
  const r = await client(base, { tgUser: tgUser(524) }).post('/app/bookings', { slug: 'barber-a', service: String(fx.beard._id), staff: 'any', startsAt: at(D1(), '18:00') });
  assert.equal(r.j.booking.staff.name, 'Jasur');
});

test("kesishuvchi bronlar: davomiylik + bufer hisobga olinadi", async () => {
  await ready(531);
  const api = client(base, { tgUser: tgUser(531) });
  const book = (svc, hhmm) => api.post('/app/bookings', { slug: 'barber-a', service: String(svc._id), staff: String(fx.aziz._id), startsAt: at(D1(), hhmm) });
  assert.equal((await book(fx.haircut, '10:00')).s, 201); // 10:00–11:00 band
  assert.equal((await book(fx.beard, '10:45')).s, 409);
  assert.equal((await book(fx.beard, '11:00')).s, 201); // 30+10 → 45 daqiqa: 11:00–11:45
  const slots = (await client(base).get(`/public/b/barber-a/slots?service=${fx.beard._id}&staff=${fx.aziz._id}&date=${D1()}`)).j.slots.map((s) => s.time);
  assert.ok(!slots.includes('09:30') && !slots.includes('11:15') && slots.includes('11:45'));
});

test("bekor qilish slotni darhol bo'shatadi; muddat o'tgach — biznes telefoni", async () => {
  const api = client(base, { tgUser: tgUser(501) });
  let r = await api.post(`/app/bookings/${fx.b501}/cancel`);
  assert.equal(r.s, 200);
  assert.equal(r.j.booking.status, 'cancelled_client');
  assert.equal(await M.SlotLock.countDocuments({ booking: fx.b501 }), 0);
  const slots = (await client(base).get(`/public/b/barber-a/slots?service=${fx.haircut._id}&staff=${fx.aziz._id}&date=${D1()}`)).j.slots;
  assert.equal(slots[0].time, '09:00');
  assert.equal((await api.post(`/app/bookings/${fx.b501}/cancel`)).s, 409);

  // Admin shu mijozga 2 soatdan kam qolgan bron qo'yadi: mijoz endi o'zi bekor qila olmaydi
  const c = await M.Client.findOne({ business: fx.biz._id, phone: '+998901234501' });
  const soon = new Date(Math.ceil((Date.now() + 65 * 60e3) / (15 * 60e3)) * 15 * 60e3).toISOString();
  r = await fx.ownerApi.post(A('/bookings'), { service: String(fx.beard._id), staff: String(fx.jasur._id), startsAt: soon, client: { id: String(c._id) } });
  assert.equal(r.s, 201, JSON.stringify(r.j));
  r = await api.post(`/app/bookings/${r.j.booking.id}/cancel`);
  assert.equal(r.s, 409);
  assert.equal(r.j.code, 'too_late');
  assert.equal(r.j.phone, '+998711112233');
  // boshqa odamning broni ko'rinmaydi
  assert.equal((await client(base, { tgUser: tgUser(531) }).post(`/app/bookings/${fx.b501}/cancel`)).s, 404);
});

test("ko'chirish: bitta tranzaksiyada; band vaqtga ko'chirilsa eski bron o'zgarmaydi", async () => {
  await ready(541);
  await ready(542);
  const a = client(base, { tgUser: tgUser(541) });
  const other = client(base, { tgUser: tgUser(542) });
  let r = await a.post('/app/bookings', { slug: 'barber-a', service: String(fx.haircut._id), staff: String(fx.aziz._id), startsAt: at(D2(), '10:00') });
  const id = r.j.booking.id;
  // o'z broni bilan kesishadigan vaqtga ham ko'chira oladi (o'zi band hisoblanmaydi)
  const slots = (await a.get(`/app/bookings/${id}/slots?date=${D2()}`)).j.slots.map((s) => s.time);
  assert.ok(slots.includes('10:30'));
  r = await a.post(`/app/bookings/${id}/reschedule`, { startsAt: at(D2(), '10:30') });
  assert.equal(r.s, 200, JSON.stringify(r.j));
  const locks = await M.SlotLock.find({ booking: id }).sort({ slotStart: 1 });
  assert.equal(locks.length, 4);
  assert.equal(locks[0].slotStart.toISOString(), at(D2(), '10:30'));
  assert.equal((await M.Booking.findById(id)).history.at(-1).action, 'rescheduled');

  await other.post('/app/bookings', { slug: 'barber-a', service: String(fx.haircut._id), staff: String(fx.aziz._id), startsAt: at(D2(), '12:00') });
  r = await a.post(`/app/bookings/${id}/reschedule`, { startsAt: at(D2(), '12:00') });
  assert.equal(r.s, 409);
  const b = await M.Booking.findById(id);
  assert.equal(b.startsAt.toISOString(), at(D2(), '10:30'));
  assert.equal(await M.SlotLock.countDocuments({ booking: id }), 4);
  const my = await a.get('/app/bookings');
  assert.equal(my.j.upcoming.length, 1);
  assert.equal(my.j.upcoming[0].business.slug, 'barber-a');
});

test('panelga Telegram orqali kirish: bot bir martalik kod yuboradi', async () => {
  const api = client(base);
  const s = await api.post('/auth/telegram/start');
  assert.equal(s.s, 200);
  assert.ok(s.j.url.startsWith('https://t.me/NavbatTestBot?start=login_'));
  assert.equal((await api.get(`/auth/telegram/status/${s.j.token}`)).j.started, false);
  await say(tgUser(100), `/start login_${s.j.token}`);
  const code = lastTo(100).body.text.match(/(\d{6})/)[1];
  assert.equal((await api.get(`/auth/telegram/status/${s.j.token}`)).j.started, true);
  assert.equal((await api.post('/auth/telegram/verify', { token: s.j.token, code: code === '111111' ? '222222' : '111111' })).s, 400);
  const v = await api.post('/auth/telegram/verify', { token: s.j.token, code });
  assert.equal(v.s, 200);
  assert.match(api.jar.cookie, /^nb_session=/);
  const me = await api.get('/auth/me');
  assert.deepEqual(me.j.memberships.map((m) => [m.business.slug, m.role]), [['barber-a', 'owner']]);
  assert.equal((await api.post('/auth/telegram/verify', { token: s.j.token, code })).s, 410); // kod bir martalik
  await api.post('/auth/logout');
  assert.equal((await client(base).get('/auth/me')).s, 401);
});

test('xodim taklif havolasi orqali ulanadi; bizneslar bir-biridan ajratilgan', async () => {
  const inv = await fx.ownerApi.post(A(`/staff/${fx.aziz._id}/invite`));
  const token = inv.j.link.split('start=inv_')[1];
  const u = tgUser(300);
  await say(u, `/start inv_${token}`);
  await press(u, 'lang:uz');
  await press(u, 'consent');
  assert.match(lastTo(300).body.text, /Aziz/);
  fx.staffUser = await M.User.findOne({ telegramId: '300' });
  assert.equal(String((await M.Staff.findById(fx.aziz._id)).user), String(fx.staffUser._id));
  await say(u, `/start inv_${token}`); // havola bir martalik
  assert.match(lastTo(300).body.text, /eskirgan/);

  const staffApi = client(base, { cookie: cookieFor(fx.staffUser) });
  const list = await staffApi.get(A(`/bookings?from=${D1()}&to=${D2()}`));
  assert.equal(list.s, 200);
  assert.ok(list.j.bookings.length > 0 && list.j.bookings.every((b) => b.staff.name === 'Aziz')); // usta faqat o'z kalendarini ko'radi
  assert.equal((await staffApi.post(A('/services'), { nameUz: 'X', durationMin: 30 })).s, 403);

  // A egasi B biznesini ko'rmaydi
  assert.equal((await fx.ownerApi.get(`/admin/b/${fx.bizB._id}/services`)).s, 404);
  assert.equal((await fx.ownerApi.get(`/admin/b/${fx.bizB._id}/bookings`)).s, 404);
  // va B ning ID'larini o'z biznesi orqali ham ishlata olmaydi
  assert.equal((await fx.ownerApi.patch(A(`/services/${fx.svcB._id}`), { price: 5 })).s, 404);
  assert.equal((await fx.ownerApi.patch(A(`/staff/${fx.staffB._id}`), { services: [String(fx.svcB._id)] })).s, 404);
  assert.equal((await fx.ownerApi.patch(A(`/staff/${fx.jasur._id}`), { services: [String(fx.svcB._id)] })).s, 400);
});

test("admin: xizmat, xodim, grafik va dam olish kunlari", async () => {
  let r = await fx.ownerApi.post(A('/services'), { nameUz: 'Bolalar sochi', nameRu: 'Детская', durationMin: 7 });
  assert.equal(r.s, 400);
  r = await fx.ownerApi.post(A('/services'), { nameUz: 'Bolalar sochi', durationMin: 30, price: 40000 });
  assert.equal(r.s, 201);
  const svc = r.j.service.id;
  // PATCH faqat yuborilgan maydonni o'zgartiradi (qolganlari standart qiymatga qaytmaydi)
  await fx.ownerApi.patch(A(`/services/${svc}`), { nameRu: 'Детская', bufferMin: 10, isActive: false, sort: 5 });
  r = await fx.ownerApi.patch(A(`/services/${svc}`), { price: 45000 });
  assert.deepEqual([r.j.service.price, r.j.service.nameRu, r.j.service.bufferMin, r.j.service.isActive, r.j.service.sort], [45000, 'Детская', 10, false, 5]);
  await fx.ownerApi.patch(A(`/services/${svc}`), { isActive: true });
  r = await fx.ownerApi.post(A('/staff'), { name: 'Temp' });
  assert.equal(r.s, 201);
  const temp = r.j.staff;
  assert.ok(temp.services.includes(svc)); // standart: barcha xizmatlar
  assert.equal(temp.workingHours.length, 6); // standart grafik: dushanba–shanba
  r = await fx.ownerApi.put(A(`/staff/${temp.id}/hours`), { workingHours: [{ day: 1, from: '10:00', to: '18:00', breaks: [{ from: '19:00', to: '20:00' }] }] });
  assert.equal(r.s, 400); // tanaffus ish vaqtidan tashqarida
  r = await fx.ownerApi.put(A(`/staff/${temp.id}/hours`), { workingHours: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, from: '10:00', to: '18:00', breaks: [] })) });
  assert.equal(r.s, 200);
  const slots = () => client(base).get(`/public/b/barber-a/slots?service=${svc}&staff=${temp.id}&date=${D1()}`);
  assert.equal((await slots()).j.slots[0].time, '10:00');
  r = await fx.ownerApi.put(A(`/staff/${temp.id}/time-off`), { timeOff: [{ from: D1(), to: D1(), note: "ta'til" }] });
  assert.equal(r.s, 200);
  assert.equal((await slots()).j.slots.length, 0);
  r = await fx.ownerApi.patch(A(''), { settings: { slotStepMin: 30, cancelHours: 4 }, slug: 'barber-a' });
  assert.equal(r.j.business.settings.slotStepMin, 30);
  assert.equal((await fx.ownerApi.patch(A(''), { slug: 'barber-b' })).s, 409);
  assert.equal((await fx.ownerApi.patch(A(''), { slug: 'Yomon Slug!' })).s, 400);
  await fx.ownerApi.patch(A(''), { settings: { slotStepMin: 15, cancelHours: 2 } });
  assert.equal((await fx.ownerApi.del(A(`/staff/${fx.aziz._id}`))).s, 409); // kelgusi bronlari bor
  assert.equal((await fx.ownerApi.del(A(`/staff/${temp.id}`))).s, 200);
  assert.equal((await fx.ownerApi.del(A(`/services/${svc}`))).s, 200);
  assert.equal((await client(base).get('/public/b/barber-a')).j.services.length, 2);
});

test("admin: qo'lda bron, Keldi/Kelmadi belgisi va statistika", async () => {
  const now = Date.now();
  const startsAt = new Date(Math.floor((now - 30 * 60e3) / (15 * 60e3)) * 15 * 60e3).toISOString();
  let r = await fx.ownerApi.post(A('/bookings'), { service: String(fx.beard._id), staff: String(fx.aziz._id), startsAt, client: { phone: '90 777 66 55', name: 'Qo\'ng\'iroq qilgan mijoz' } });
  assert.equal(r.s, 201, JSON.stringify(r.j));
  assert.equal(r.j.booking.source, 'admin');
  assert.equal(r.j.booking.client.phone, '+998907776655');
  const id = r.j.booking.id;
  r = await fx.ownerApi.post(A('/bookings'), { service: String(fx.beard._id), staff: String(fx.aziz._id), startsAt, client: { phone: '+998907776655' } });
  assert.equal(r.s, 409);
  r = await fx.ownerApi.patch(A(`/bookings/${id}`), { action: 'no_show' });
  assert.equal(r.j.booking.status, 'no_show');
  assert.equal(r.j.booking.client.noShowCount, 1);
  r = await fx.ownerApi.patch(A(`/bookings/${id}`), { action: 'arrived' });
  assert.equal(r.j.booking.client.noShowCount, 0);
  // kelgusi bronni "Keldi" deb bo'lmaydi
  const future = await M.Booking.findOne({ business: fx.biz._id, status: 'confirmed', startsAt: { $gt: new Date(now + 3 * 3600e3) } });
  assert.equal((await fx.ownerApi.patch(A(`/bookings/${future._id}`), { action: 'arrived' })).s, 400);
  // admin boshqa ustaga ko'chiradi
  r = await fx.ownerApi.patch(A(`/bookings/${future._id}`), { action: 'reschedule', startsAt: at(D3(), '17:00'), staff: String(fx.jasur._id) });
  assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal(r.j.booking.staff.name, 'Jasur');
  r = await fx.ownerApi.patch(A(`/bookings/${future._id}`), { action: 'cancel', reason: 'Usta kasal' });
  assert.equal(r.j.booking.status, 'cancelled_business');
  const st = await fx.ownerApi.get(A('/stats'));
  assert.equal(st.s, 200);
  assert.ok(st.j.today >= 1 && st.j.cancelled >= 1);
  const cl = await fx.ownerApi.get(A('/clients?q=7776655'));
  assert.equal(cl.j.clients[0].name, "Qo'ng'iroq qilgan mijoz");
  r = await fx.ownerApi.patch(A(`/clients/${cl.j.clients[0].id}`), { onlineBlocked: true, note: 'VIP emas' });
  assert.equal(r.j.client.onlineBlocked, true);
  const search = await fx.ownerApi.get(A(`/bookings?from=${time.todayStr()}&to=${time.todayStr()}&q=Qo'ng'iroq`));
  assert.equal(search.j.bookings.length, 1);
});

test('SMS orqali kirish: 5 daqiqa, 5 urinish, raqamga daqiqasiga 1 ta', async () => {
  const { sentLog } = await import('../src/sms.js');
  await M.User.updateOne({ _id: fx.owner._id }, { phone: '+998901112233' });
  const api = client(base);
  let r = await api.post('/auth/otp/request', { phone: '90 111 22 33' });
  assert.equal(r.s, 200);
  assert.equal(sentLog.length, 1);
  assert.equal(sentLog[0].phone, '+998901112233');
  assert.equal((await api.post('/auth/otp/request', { phone: '+998901112233' })).s, 429);
  const code = sentLog[0].text.match(/(\d{6})/)[1];
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await api.post('/auth/otp/verify', { phone: '901112233', code: wrong })).s, 400);
  assert.equal((await api.post('/auth/otp/verify', { phone: '901112233', code })).s, 429); // 5 urinishdan keyin kod o'chadi
  await M.AuthCode.deleteMany({ kind: 'sms' });
  await api.post('/auth/otp/request', { phone: '901112233' });
  r = await api.post('/auth/otp/verify', { phone: '901112233', code: sentLog.at(-1).text.match(/(\d{6})/)[1] });
  assert.equal(r.s, 200);
  assert.equal(r.j.memberships[0].role, 'owner');
  // biznesga ulanmagan raqamga SMS ketmaydi, javob esa bir xil
  const n = sentLog.length;
  r = await api.post('/auth/otp/request', { phone: '+998935550000' });
  assert.equal(r.s, 200);
  assert.equal(sentLog.length, n);
});

test('bot: mijoz havola orqali kiradi — til, rozilik, telefon, keyin biznes kartasi', async () => {
  const u = tgUser(600, { language_code: 'en' });
  await say(u, '/start barber-a');
  assert.ok(lastTo(600).body.reply_markup.inline_keyboard[0].some((b) => b.callback_data === 'lang:ru'));
  await press(u, 'lang:ru');
  assert.match(lastTo(600).body.text, /Политика конфиденциальности/);
  await press(u, 'consent');
  assert.ok(lastTo(600).body.reply_markup.keyboard[0][0].request_contact);
  await say(u, '', { contact: { user_id: 999999, phone_number: '998900000000' } });
  assert.match(lastTo(600).body.text, /свой контакт/);
  await say(u, '', { contact: { user_id: 600, phone_number: '+998 90 000 06 00' } });
  const card = lastTo(600).body;
  assert.match(card.text, /Barber A/);
  assert.equal(card.reply_markup.inline_keyboard[0][0].web_app.url, 'https://navbat.test/app?b=barber-a');
  const user = await M.User.findOne({ telegramId: '600' });
  assert.equal(user.phone, '+998900000600');
  assert.equal(user.lang, 'ru');
  await say(u, '/start yoq-biznes');
  assert.match(lastTo(600).body.text, /не найден/);
});

test("bot: «Biznes qo'shish» — 4 savol, havola va panel", async () => {
  const u = tgUser(700);
  await say(u, '/add_business');
  await press(u, 'lang:uz');
  await press(u, 'consent');
  assert.match(lastTo(700).body.text, /nomi/);
  await say(u, 'Gulnoza Salon');
  assert.ok(lastTo(700).body.reply_markup.inline_keyboard.flat().some((b) => b.callback_data === 'cat:beauty'));
  await press(u, 'cat:beauty');
  await say(u, 'Chilonzor 5');
  await say(u, '12345');
  assert.match(lastTo(700).body.text, /noto'g'ri/);
  await say(u, '901234567');
  const text = lastTo(700).body.text;
  assert.match(text, /t\.me\/NavbatTestBot\?start=gulnoza-salon/);
  assert.match(text, /https:\/\/navbat\.test\/panel/);
  const b = await M.Business.findOne({ slug: 'gulnoza-salon' });
  assert.equal(b.category, 'beauty');
  assert.equal(b.phone, '+998901234567');
  const owner = await M.User.findOne({ telegramId: '700' });
  assert.ok(await M.Member.exists({ business: b._id, user: owner._id, role: 'owner' }));
});

test("xabarlar: yangi bron ustaga va egaga; 1 soat oldin tugmali eslatma; «Bekor qilish»", async () => {
  const notify = await import('../src/notify.js');
  await notify.processQueue(); // oldingi testlardan qolganlar
  clearCalls();
  await ready(551);
  const api = client(base, { tgUser: tgUser(551) });
  const startsAt = at(D3(), '12:00');
  const r = await api.post('/app/bookings', { slug: 'barber-a', service: String(fx.haircut._id), staff: String(fx.aziz._id), startsAt });
  assert.equal(r.s, 201);
  await notify.processQueue();
  assert.match(lastTo(300).body.text, /Yangi bron/); // usta
  assert.match(lastTo(100).body.text, /Yangi bron/); // ega
  const toClient = lastTo(551).body;
  assert.match(toClient.text, /Bron tasdiqlandi/);
  assert.equal(toClient.reply_markup.inline_keyboard[0][0].web_app.url, 'https://navbat.test/app/my');

  const rem = await M.Notification.findOne({ booking: r.j.booking.id, type: 'reminder_1h' });
  assert.equal(rem.sendAt.toISOString(), new Date(new Date(startsAt).getTime() - 3600e3).toISOString());
  await notify.processQueue(new Date(new Date(startsAt).getTime() - 59 * 60e3));
  const reminder = lastTo(551).body;
  assert.match(reminder.text, /1 soatdan keyin/);
  const [ok, cx] = reminder.reply_markup.inline_keyboard[0];
  assert.equal(ok.callback_data, `ok:${r.j.booking.id}`);
  await press(tgUser(551), cx.callback_data);
  const confirm = tgCalls.filter((c) => c.method === 'editMessageReplyMarkup').at(-1).body.reply_markup.inline_keyboard[0];
  assert.equal(confirm[0].callback_data, `cy:${r.j.booking.id}`);
  await press(tgUser(551), confirm[0].callback_data);
  assert.equal((await M.Booking.findById(r.j.booking.id)).status, 'cancelled_client');
  await notify.processQueue();
  assert.match(lastTo(300).body.text, /bekor qilindi/);
  // bloklangan chatga xabar qayta urinilmaydi
  const bad = await M.User.create({ telegramId: 'blocked', lang: 'uz' });
  await M.Notification.create({ type: 'event', user: bad._id, sendAt: new Date(), payload: { text: 'x' } });
  await notify.processQueue();
  assert.equal((await M.Notification.findOne({ user: bad._id })).status, 'failed');
});

test('kunlik ro\'yxat 08:00 da: ustaga o\'ziniki, egaga butun biznes; ikki marta ketmaydi', async () => {
  const notify = await import('../src/notify.js');
  const at0805 = time.fromLocal(D1(), 8 * 60 + 5);
  const made = await notify.runDigest(at0805);
  assert.ok(made >= 2);
  const own = await M.Notification.findOne({ type: 'digest', user: fx.staffUser._id });
  assert.match(own.payload.text, /Bugungi kun tartibi/);
  assert.ok(!/\(Jasur\)/.test(own.payload.text));
  const ownerDigest = await M.Notification.findOne({ type: 'digest', user: fx.owner._id, business: fx.biz._id });
  assert.match(ownerDigest.payload.text, /\(Jasur\)/);
  assert.equal(await notify.runDigest(at0805), 0);
  assert.equal(await notify.runDigest(time.fromLocal(D1(), 7 * 60)), 0); // 08:00 dan oldin emas
});

test('webhook faqat maxfiy sarlavha bilan; super-admin biznesni bloklaydi', async () => {
  const { webhookSecret } = await import('../src/telegram.js');
  const hook = (h) => fetch(`${base}/telegram/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ update_id: 1 }) });
  assert.equal((await hook({})).status, 403);
  assert.equal((await hook({ 'X-Telegram-Bot-Api-Secret-Token': webhookSecret() })).status, 200);

  const sa = await M.User.create({ telegramId: '999', firstName: 'Super' });
  const saApi = client(base, { cookie: cookieFor(sa) });
  assert.equal((await fx.ownerApi.get('/super/businesses')).s, 404);
  assert.equal((await fx.ownerApi.get('/super/ip')).s, 404);
  assert.ok((await saApi.get('/super/ip')).j.ip);
  const list = await saApi.get('/super/businesses');
  assert.ok(list.j.businesses.some((x) => x.slug === 'barber-b'));
  assert.equal((await saApi.patch(`/super/businesses/${fx.bizB._id}`, { status: 'blocked' })).s, 200);
  assert.equal((await client(base).get('/public/b/barber-b')).s, 404);
  assert.equal((await client(base, { cookie: cookieFor(fx.ownerB) }).get(`/admin/b/${fx.bizB._id}/services`)).s, 403);
});

test("kun o'tgach belgilanmagan bronlar «Keldi» bo'ladi", async () => {
  const notify = await import('../src/notify.js');
  const n = await notify.autoArrive(time.fromLocal(time.addDays(time.todayStr(), 30), 0));
  assert.ok(n > 0);
  assert.equal(await M.Booking.countDocuments({ business: fx.biz._id, status: 'confirmed' }), 0);
});

test("ma'lumotlarni o'chirish: /delete_me", async () => {
  const u = tgUser(541);
  await say(u, '/delete_me');
  await press(u, 'del:yes');
  assert.equal(await M.User.countDocuments({ telegramId: '541' }), 0);
  const c = await M.Client.findOne({ business: fx.biz._id, name: "O'chirilgan mijoz" });
  assert.ok(c && !c.phone && !c.user);
  // biznes egasi avval biznesni topshirishi kerak
  await say(tgUser(100), '/delete_me');
  await press(tgUser(100), 'del:yes');
  assert.ok(await M.User.exists({ telegramId: '100' }));
});
