import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });
const opts = { timestamps: true };

export const LANGS = ['uz', 'ru'];
export const ROLES = ['owner', 'admin', 'staff'];
export const CATEGORIES = ['barbershop', 'beauty', 'dental', 'clinic', 'spa', 'other'];
// Slotni band qiladigan holatlar (bekor qilinganlar slotni bo'shatadi)
export const BLOCKING = ['confirmed', 'arrived', 'no_show'];
export const STATUSES = ['confirmed', 'cancelled_client', 'cancelled_business', 'arrived', 'no_show'];

/* users — barcha Telegram foydalanuvchilari (mijoz, usta, ega), rolidan qat'i nazar */
const userSchema = new Schema(
  {
    telegramId: { type: String, index: { unique: true, sparse: true } },
    phone: { type: String, index: true },
    firstName: { type: String, default: '' },
    lastName: { type: String, default: '' },
    username: { type: String, default: '' },
    lang: { type: String, enum: LANGS },
    consentAt: Date,
    // Bot suhbatidagi holat: { step, data, pending } (masalan, "Biznes qo'shish" savollari)
    botState: { type: Schema.Types.Mixed, default: null },
    blocked: { type: Boolean, default: false },
  },
  opts
);
userSchema.virtual('name').get(function name() {
  return [this.firstName, this.lastName].filter(Boolean).join(' ') || (this.username ? `@${this.username}` : '');
});
export const User = model('User', userSchema);

/* businesses */
const settingsSchema = new Schema(
  {
    slotStepMin: { type: Number, enum: [15, 30], default: 15 },
    cancelHours: { type: Number, min: 0, max: 24, default: 2 }, // mijoz shu soatgacha bekor qila/ko'chira oladi
    minLeadMin: { type: Number, min: 0, max: 1440, default: 60 }, // hozirdan kamida shuncha keyingi slotlar
    maxDaysAhead: { type: Number, min: 7, max: 60, default: 14 },
    remind24h: { type: Boolean, default: false },
  },
  { _id: false }
);
const businessSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORIES, default: 'other' },
    address: { type: String, default: '' },
    landmark: { type: String, default: '' }, // mo'ljal
    location: { lat: Number, lng: Number },
    phone: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    settings: { type: settingsSchema, default: () => ({}) },
    status: { type: String, enum: ['active', 'blocked', 'deleted'], default: 'active' },
    owner: ref('User'),
  },
  opts
);
export const Business = model('Business', businessSchema);

/* members — kim qaysi biznesda qanday rolda (owner, admin, staff) */
const memberSchema = new Schema({ business: { ...ref('Business'), required: true }, user: { ...ref('User'), required: true }, role: { type: String, enum: ROLES, required: true } }, opts);
memberSchema.index({ business: 1, user: 1 }, { unique: true });
memberSchema.index({ user: 1 });
export const Member = model('Member', memberSchema);

/* staff — usta/shifokor; grafik va dam olish kunlari hujjat ichida */
const hm = { type: String, match: /^([01]\d|2[0-3]):(00|15|30|45)$|^24:00$/ };
const staffSchema = new Schema(
  {
    business: { ...ref('Business'), required: true, index: true },
    user: ref('User'), // taklif havolasi orqali bog'langan Telegram akkaunt
    name: { type: String, required: true, trim: true },
    photoUrl: { type: String, default: '' },
    services: [ref('Service')],
    // day: 1 = dushanba ... 7 = yakshanba; ro'yxatda yo'q kun — dam olish
    workingHours: [{ _id: false, day: { type: Number, min: 1, max: 7 }, from: hm, to: hm, breaks: [{ _id: false, from: hm, to: hm }] }],
    // Ta'til va dam olish kunlari: from..to (YYYY-MM-DD, ikkalasi ham kiradi)
    timeOff: [{ from: String, to: String, note: { type: String, default: '' } }],
    isActive: { type: Boolean, default: true },
    archived: { type: Boolean, default: false },
    sort: { type: Number, default: 0 },
  },
  opts
);
export const Staff = model('Staff', staffSchema);

/* services */
const serviceSchema = new Schema(
  {
    business: { ...ref('Business'), required: true, index: true },
    nameUz: { type: String, required: true, trim: true },
    nameRu: { type: String, default: '', trim: true },
    category: { type: String, default: '', trim: true }, // guruh nomi, masalan "Soch", "Soqol"
    durationMin: { type: Number, required: true, min: 5, max: 600 },
    bufferMin: { type: Number, default: 0, min: 0, max: 120 },
    price: { type: Number, default: 0, min: 0 }, // so'm, butun son
    isActive: { type: Boolean, default: true },
    archived: { type: Boolean, default: false },
    sort: { type: Number, default: 0 },
  },
  opts
);
export const Service = model('Service', serviceSchema);

/* clients — bitta odam har biznesda alohida mijoz yozuvi */
const clientSchema = new Schema(
  {
    business: { ...ref('Business'), required: true },
    user: ref('User'),
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    note: { type: String, default: '' },
    visits: { type: Number, default: 0 },
    noShowCount: { type: Number, default: 0 },
    onlineBlocked: { type: Boolean, default: false }, // biznes onlayn bronni cheklagan
  },
  opts
);
clientSchema.index({ business: 1, user: 1 }, { unique: true, partialFilterExpression: { user: { $type: 'objectId' } } });
clientSchema.index({ business: 1, phone: 1 });
export const Client = model('Client', clientSchema);

/* bookings — asosiy kolleksiya */
const bookingSchema = new Schema(
  {
    business: { ...ref('Business'), required: true },
    client: { ...ref('Client'), required: true },
    user: ref('User'), // mijozning Telegram akkaunti (qo'lda bronda bo'lmasligi mumkin)
    staff: { ...ref('Staff'), required: true },
    service: { ...ref('Service'), required: true },
    serviceName: { uz: String, ru: String }, // tarix uchun nusxa: xizmat keyin o'zgarsa ham saqlanadi
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true }, // xizmat tugashi (mijozga ko'rsatiladi)
    blockedUntil: { type: Date, required: true }, // + bufer, 15 daqiqaga yaxlitlangan: slot shu vaqtgacha band
    durationMin: Number,
    price: { type: Number, default: 0 },
    status: { type: String, enum: STATUSES, default: 'confirmed' },
    source: { type: String, enum: ['bot', 'admin'], default: 'bot' },
    cancelReason: { type: String, default: '' },
    cancelledAt: Date,
    clientConfirmedAt: Date, // eslatmadagi "Kelaman" tugmasi
    createdBy: ref('User'),
    history: [{ _id: false, at: { type: Date, default: Date.now }, action: String, by: ref('User'), from: Date, to: Date, note: String }],
  },
  opts
);
bookingSchema.index({ staff: 1, startsAt: 1 });
bookingSchema.index({ business: 1, startsAt: 1 });
bookingSchema.index({ user: 1, startsAt: -1 });
bookingSchema.index({ status: 1, blockedUntil: 1 });
export const Booking = model('Booking', bookingSchema);

/* slotlocks — ikki marta bron qilishning bazadagi to'sig'i: har 15 daqiqalik bo'lak uchun bitta yozuv */
const slotLockSchema = new Schema({ staff: { ...ref('Staff'), required: true }, slotStart: { type: Date, required: true }, booking: { ...ref('Booking'), required: true } });
slotLockSchema.index({ staff: 1, slotStart: 1 }, { unique: true });
slotLockSchema.index({ booking: 1 });
export const SlotLock = model('SlotLock', slotLockSchema);

/* notifications — Telegram xabarlari navbati va tarixi */
const notificationSchema = new Schema(
  {
    business: ref('Business'),
    booking: ref('Booking'),
    user: ref('User'),
    type: { type: String, required: true }, // event | reminder_1h | reminder_24h | digest
    sendAt: { type: Date, required: true },
    sentAt: Date,
    status: { type: String, enum: ['pending', 'sending', 'sent', 'failed', 'cancelled'], default: 'pending' },
    attempts: { type: Number, default: 0 },
    error: String,
    payload: { type: Schema.Types.Mixed }, // tayyor matn va tugmalar (voqea xabarlari uchun)
    dedupeKey: { type: String, index: { unique: true, sparse: true } }, // bitta eslatma/kunlik ro'yxat ikki marta ketmasligi uchun
  },
  opts
);
notificationSchema.index({ status: 1, sendAt: 1 });
notificationSchema.index({ booking: 1 });
export const Notification = model('Notification', notificationSchema);

/* authcodes — kirish kodlari va taklif havolalari; muddati o'tgach TTL indeks o'zi o'chiradi */
const authCodeSchema = new Schema(
  {
    kind: { type: String, enum: ['tg_login', 'sms', 'invite'], required: true },
    tokenHash: { type: String, index: { unique: true, sparse: true } }, // tg_login va invite havolasidagi token (sha256)
    user: ref('User'),
    telegramId: String,
    phone: String,
    codeHash: String,
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    // invite uchun
    business: ref('Business'),
    role: { type: String, enum: ROLES },
    staff: ref('Staff'),
    createdBy: ref('User'),
  },
  opts
);
authCodeSchema.index({ kind: 1, phone: 1, createdAt: -1 });
export const AuthCode = model('AuthCode', authCodeSchema);

export const ALL_MODELS = [User, Business, Member, Staff, Service, Client, Booking, SlotLock, Notification, AuthCode];
