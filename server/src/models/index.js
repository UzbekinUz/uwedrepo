import mongoose from 'mongoose';
import { FACULTY_KEYS, FORMATS, LANGUAGES, MATERIAL_TYPES, EXAM_TYPES } from '../data/meta.js';

const { Schema, model } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 130 },
    // To'liq F.I.Sh. — foydalanuvchi o'zi kiritadi (Telegram ismi o'rniga). lastName bo'lsa — kiritilgan.
    lastName: { type: String, trim: true, maxlength: 40 },
    firstName: { type: String, trim: true, maxlength: 40 },
    middleName: { type: String, trim: true, maxlength: 40 },
    // Telegram orqali kirgan foydalanuvchida email va parol bo'lmaydi
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    telegramId: { type: String, unique: true, sparse: true },
    phone: { type: String, trim: true, maxlength: 20 },
    role: { type: String, enum: ['student', 'tutor', 'admin'], default: 'student' },
    blocked: { type: Boolean, default: false },
    faculty: { type: String, enum: FACULTY_KEYS },
    year: { type: Number, min: 1, max: 4 },
    telegram: { type: String, trim: true, maxlength: 64 },
    premiumUntil: Date, // Premium obuna shu vaqtgacha faol
    premiumTrialUsed: { type: Boolean, default: false }, // 7 kunlik bepul sinov bir marta beriladi
    // Kuzatilayotgan fanlar: yangi material tasdiqlansa Telegram orqali xabar keladi, kabinetda ko'rinadi
    followedSubjects: { type: [ref('Subject')], default: [] },
  },
  { timestamps: true }
);

const subjectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    faculty: { type: String, enum: [...FACULTY_KEYS, 'all'], required: true },
    years: { type: [Number], default: [1, 2, 3, 4] },
    category: { type: String, enum: ['core', 'extra'], default: 'core' },
    description: { type: String, default: '' },
    topics: { type: [{ type: String, trim: true, maxlength: 300 }], default: [] }, // mavzular ketma-ketligi (sillabus)
    telegramGroup: { type: String, default: '' },
    // false bo'lsa talabalarga ko'rinmaydi (arxiv), lekin nazorat sanalari va materiallari saqlanadi
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const examSchema = new Schema(
  {
    subject: ref('Subject', { required: true }),
    type: { type: String, enum: EXAM_TYPES, required: true },
    date: { type: Date, required: true },
    note: { type: String, default: '' },
    reminded: { type: Boolean, default: false }, // Telegram eslatmasi yuborilganmi
  },
  { timestamps: true }
);

const tutorSchema = new Schema(
  {
    user: ref('User', { required: true, unique: true }),
    subjects: [ref('Subject')],
    headline: { type: String, required: true, maxlength: 120 },
    bio: { type: String, default: '', maxlength: 1500 },
    experience: { type: String, default: '', maxlength: 300 },
    pricePerHour: { type: Number, required: true, min: 10000, max: 2000000 },
    formats: { type: [{ type: String, enum: FORMATS }], default: ['online'] },
    languages: { type: [{ type: String, enum: LANGUAGES }], default: ['uz'] },
    // day: 0=yakshanba ... 6=shanba; from/to: "HH:00"
    availability: [{ day: { type: Number, min: 0, max: 6 }, from: String, to: String, _id: false }],
    telegram: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    rejectReason: { type: String, default: '', maxlength: 300 },
    featured: { type: Boolean, default: false },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    lessonsCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const materialSchema = new Schema(
  {
    subject: ref('Subject', { required: true }),
    title: { type: String, required: true, trim: true, maxlength: 140 },
    type: { type: String, enum: MATERIAL_TYPES, required: true },
    // Tashqi havola (Drive, Telegram...) yoki saytning o'zida o'qiladigan matn (body). Bittasi bo'lishi shart.
    url: { type: String, default: '' },
    body: { type: String, default: '', maxlength: 100000 },
    order: { type: Number, default: 0 }, // fan mavzulari tartibi (1, 2, ...): mavzu konspektlari shu bo'yicha saralanadi
    description: { type: String, default: '', maxlength: 500 },
    author: ref('User'),
    status: { type: String, enum: ['pending', 'approved'], default: 'pending' },
    premiumRewarded: { type: Boolean, default: false }, // muallifga tasdiqlangani uchun premium kunlar berilgan
    notified: { type: Boolean, default: false }, // fanni kuzatayotganlarga 'yangi material' xabari yuborilganmi
  },
  { timestamps: true }
);

const bookingSchema = new Schema(
  {
    student: ref('User', { required: true }),
    tutor: ref('Tutor', { required: true }),
    subject: ref('Subject', { required: true }),
    startsAt: { type: Date, required: true },
    durationMin: { type: Number, default: 60 },
    price: Number,
    discount: { type: Number, default: 0 },
    premiumDiscount: { type: Number, default: 0 }, // shundan premium chegirmasi (platforma komissiyasidan)
    total: Number,
    commission: Number,
    payout: Number,
    status: { type: String, enum: ['pending', 'confirmed', 'paid', 'completed', 'cancelled'], default: 'pending' },
    paymentMethod: { type: String, enum: ['click', 'payme', 'card', 'manual'] },
    payment: ref('Payment'), // bronni yopgan to'lov tranzaksiyasi
    paymentTest: { type: Boolean, default: false }, // sinov rejimidagi to'lov: haqiqiy pul o'tkazilmagan
    payoutPaid: { type: Boolean, default: false }, // repetitorga ulushi o'tkazib berilganmi
    payoutAt: Date,
    paidAt: Date,
    refunded: { type: Boolean, default: false },
    note: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);
bookingSchema.index({ tutor: 1, startsAt: 1 });
// Bir vaqtda ikki so'rov bir slotni ololmasligi uchun: faol bronlar orasida (tutor, vaqt) noyob
bookingSchema.index(
  { tutor: 1, startsAt: 1 },
  { unique: true, name: 'tutor_slot_active', partialFilterExpression: { status: { $in: ['pending', 'confirmed', 'paid', 'completed'] } } }
);

// To'lov tranzaksiyasi: har bir «To'lash» bosilishi — alohida yozuv (Payme/Click tranzaksiyasi yoki sinov to'lovi)
const paymentSchema = new Schema(
  {
    kind: { type: String, enum: ['booking', 'premium'], default: 'booking' },
    booking: ref('Booking'), // kind=booking
    plan: String, // kind=premium: month | semester | year
    days: Number, // kind=premium: necha kunlik obuna
    student: ref('User', { required: true }), // to'lovchi
    provider: { type: String, enum: ['payme', 'click'], required: true },
    mode: { type: String, enum: ['demo', 'live'], required: true }, // demo — haqiqiy pul yechilmaydi
    amount: { type: Number, required: true }, // so'm
    // created — talaba to'lov sahifasiga o'tdi; pending — provayder tranzaksiya ochdi; paid; cancelled
    status: { type: String, enum: ['created', 'pending', 'paid', 'cancelled'], default: 'created' },
    extId: String, // Payme tranzaksiya id si yoki Click click_trans_id
    extTime: Number, // Payme: tranzaksiya yaratilgan vaqt (provayder vaqti, ms)
    prepareId: Number, // Click: merchant_prepare_id
    state: Number, // Payme holati: 1 yaratilgan, 2 bajarilgan, -1 / -2 bekor qilingan
    createTime: Number,
    performTime: Number,
    cancelTime: Number,
    reason: Number, // Payme bekor qilish sababi
    refunded: { type: Boolean, default: false }, // bron bekor qilingani uchun pul qaytarilishi kerak
    paidAt: Date,
  },
  { timestamps: true }
);
paymentSchema.index({ provider: 1, extId: 1 }, { unique: true, partialFilterExpression: { extId: { $type: 'string' } } });
paymentSchema.index({ booking: 1, createdAt: -1 });
paymentSchema.index({ student: 1, kind: 1, createdAt: -1 });
paymentSchema.index({ provider: 1, createTime: 1 });

const reviewSchema = new Schema(
  {
    booking: ref('Booking', { required: true, unique: true }),
    student: ref('User', { required: true }),
    tutor: ref('Tutor', { required: true }),
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, default: '', maxlength: 800 },
    hidden: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const surveySchema = new Schema(
  {
    role: { type: String, enum: ['student', 'tutor'], default: 'student' },
    faculty: String,
    year: Number,
    searchHoursPerWeek: Number,
    trustReviews: { type: Number, min: 1, max: 5 },
    willingToPay: Boolean,
    monthlyBudget: Number,
    tutorInterest: Boolean,
    needs: [String],
    comment: { type: String, maxlength: 800 },
  },
  { timestamps: true }
);

// Telegram bot orqali bir martalik kod: sayt token yaratadi, bot kod beradi, foydalanuvchi kodni saytga kiritadi
const telegramLoginSchema = new Schema(
  {
    token: { type: String, required: true, unique: true },
    code: String,
    attempts: { type: Number, default: 0 },
    telegramId: String,
    username: String,
    firstName: String,
    lastName: String,
    phone: String,
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const visitSchema = new Schema({ sid: String, path: String, ref: String }, { timestamps: { createdAt: true, updatedAt: false } });
visitSchema.index({ createdAt: 1 });

export const User = model('User', userSchema);
export const Subject = model('Subject', subjectSchema);
export const Exam = model('Exam', examSchema);
export const Tutor = model('Tutor', tutorSchema);
export const Material = model('Material', materialSchema);
export const Booking = model('Booking', bookingSchema);
export const Payment = model('Payment', paymentSchema);
export const Review = model('Review', reviewSchema);
export const Survey = model('Survey', surveySchema);
export const Visit = model('Visit', visitSchema);
export const TelegramLogin = model('TelegramLogin', telegramLoginSchema);

// Admin tomonidan boshqariladigan sozlamalar (bitta hujjat)
const settingsSchema = new Schema({
  key: { type: String, default: 'main', unique: true },
  commission: Number,
  firstLessonDiscount: Number,
  cancelHours: Number,
  registrationOpen: Boolean,
  banner: { text: { type: String, maxlength: 200, default: '' }, kind: { type: String, enum: ['info', 'warn'], default: 'info' }, active: { type: Boolean, default: false } },
  aiEnabled: Boolean, // testlardagi "Nega noto'g'ri?" AI izohi
  aiDailyLimit: Number, // bitta talabaga kuniga nechta AI izoh
  telegramReminders: Boolean, // nazorat eslatmalari va yangi test xabarlari
  pinnedQuiz: { type: String, default: "" }, // qadalgan test (id) — saytga kirganda tepada ko'rinadi
  premium: {
    enabled: Boolean,
    priceMonth: Number,
    priceSemester: Number,
    priceYear: Number,
    lessonDiscount: Number, // premium talabaga dars chegirmasi, % (platforma komissiyasidan)
    aiDailyLimit: Number,
    trialDays: Number,
    rewardDays: Number, // tasdiqlangan material uchun beriladigan kunlar
  },
});

// Admin harakatlari jurnali
const auditSchema = new Schema(
  { admin: ref('User'), adminName: String, action: String, target: String, meta: Schema.Types.Mixed },
  { timestamps: { createdAt: true, updatedAt: false } }
);
auditSchema.index({ createdAt: -1 });

// Telegram orqali yuborilgan e'lonlar
const announcementSchema = new Schema(
  {
    text: { type: String, required: true, maxlength: 1000 },
    audience: { type: String, enum: ['all', 'students', 'tutors'], default: 'all' },
    total: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    status: { type: String, enum: ['sending', 'done'], default: 'sending' },
    by: ref('User'),
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/* ---------- Mashq testlari ---------- */
const questionSchema = new Schema({
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  options: { type: [{ type: String, trim: true, maxlength: 500 }], validate: (v) => v.length >= 2 && v.length <= 6 },
  correct: { type: Number, required: true, min: 0, max: 5 },
  explanation: { type: String, default: '', maxlength: 2000 }, // muallif izohi (AI'siz ham ko'rinadi)
});

const quizSchema = new Schema(
  {
    subject: ref('Subject', { required: true }),
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', maxlength: 500 },
    author: ref('User', { required: true }),
    byTutor: { type: Boolean, default: false }, // repetitor tuzgan: "Repetitor tekshirgan" belgisi
    // Repetitor tuzgan test admin tasdiqlaguncha talabalarga ko'rinmaydi; admin tuzgani darhol chiqadi
    status: { type: String, enum: ['pending', 'approved', 'hidden'], default: 'pending' },
    questions: { type: [questionSchema], validate: (v) => v.length >= 1 && v.length <= 60 },
    attempts: { type: Number, default: 0 },
    // Imtihon rejimi: vaqt chegarasi (daqiqa, 0 — cheklovsiz) va natijada faqat to'g'ri/xato soni ko'rinadi
    timeLimit: { type: Number, default: 0, min: 0, max: 300 },
    hideReview: { type: Boolean, default: false },
    singleAttempt: { type: Boolean, default: false },
    opensAt: Date, // shu vaqtgacha talabalar savollarni ko'ra olmaydi va boshlay olmaydi // har talaba faqat bir marta yechadi (adminlar sinab ko'rishi mumkin)
    notified: { type: Boolean, default: false }, // talabalarga 'yangi test' xabari yuborilganmi
  },
  { timestamps: true }
);
quizSchema.index({ subject: 1, status: 1 });

const quizAttemptSchema = new Schema(
  {
    quiz: ref('Quiz', { required: true }),
    student: ref('User', { required: true }),
    answers: [Number],
    score: Number,
    total: Number,
    startedAt: Date,
    durationSec: Number, // testni boshlagandan topshirgunga qadar ketgan vaqt
    late: Boolean, // vaqt chegarasidan sezilarli kech topshirilgan
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
quizAttemptSchema.index({ student: 1, createdAt: -1 });

// Testni boshlash vaqti: sahifa yangilansa ham taymer davom etadi, sarflangan vaqt serverda hisoblanadi
const quizSessionSchema = new Schema(
  {
    quiz: ref('Quiz', { required: true }),
    student: ref('User', { required: true }),
    startedAt: { type: Date, default: Date.now },
    done: { type: Boolean, default: false },
  },
  { timestamps: false }
);
quizSessionSchema.index({ quiz: 1, student: 1, startedAt: -1 });

// AI izohlari keshi: bir savol + bir xil noto'g'ri javob uchun AI qayta chaqirilmaydi (pul tejaladi)
const aiExplainSchema = new Schema(
  { quiz: ref('Quiz'), question: Schema.Types.ObjectId, chosen: Number, lang: String, text: String },
  { timestamps: { createdAt: true, updatedAt: false } }
);
aiExplainSchema.index({ question: 1, chosen: 1, lang: 1 }, { unique: true });

// Har bir foydalanuvchining kunlik AI so'rovlari soni (Toshkent kuni bo'yicha)
const aiUsageSchema = new Schema({ user: ref('User', { required: true }), day: { type: String, required: true }, count: { type: Number, default: 0 } });
aiUsageSchema.index({ user: 1, day: 1 }, { unique: true });

export const Quiz = model('Quiz', quizSchema);
export const QuizAttempt = model('QuizAttempt', quizAttemptSchema);
export const QuizSession = model('QuizSession', quizSessionSchema);
export const AiExplain = model('AiExplain', aiExplainSchema);
export const AiUsage = model('AiUsage', aiUsageSchema);

export const Settings = model('Settings', settingsSchema);
export const AuditLog = model('AuditLog', auditSchema);
export const Announcement = model('Announcement', announcementSchema);
