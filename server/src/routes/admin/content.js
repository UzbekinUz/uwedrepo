import { Router } from 'express';
import { z } from 'zod';
import { Subject, Exam, Material, Tutor, Quiz, QuizAttempt, QuizSession, AiExplain } from '../../models/index.js';
import { STARTER_SUBJECTS } from '../../seed.js';
import { wrap, HttpError, escapeRegex } from '../../middleware/util.js';
import { FACULTY_KEYS, EXAM_TYPES, MATERIAL_TYPES } from '../../data/meta.js';
import { audit, toCsv, sendCsv } from './helpers.js';
import { quizStats, pct } from '../../quizStats.js';
import { notifyNewMaterial, notifyNewQuiz } from '../../reminders.js';
import { getSettings, saveSettings } from '../../settings.js';
import { addPremiumDays } from '../../premium.js';
import { notifyUser } from '../../telegram.js';

const r = Router();

/* ---------- Fanlar ---------- */
const subjectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  faculty: z.enum([...FACULTY_KEYS, 'all']),
  years: z.array(z.number().int().min(1).max(4)).min(1),
  category: z.enum(['core', 'extra']).default('core'),
  description: z.string().max(500).optional(),
  topics: z.array(z.string().trim().min(1).max(300)).max(80).optional(),
  telegramGroup: z.union([z.string().url().refine((u) => /^https?:\/\//i.test(u), 'Faqat http(s) havola'), z.literal('')]).optional(),
  active: z.boolean().optional(),
});

// Admin ko'radigan to'liq ro'yxat: yashirinlari ham, hamda har bir fanga bog'liq repetitor, sana va material soni
r.get('/subjects', wrap(async (_req, res) => {
  const [subjects, tut, exams, mats] = await Promise.all([
    Subject.find().sort({ category: 1, name: 1 }).lean(),
    Tutor.aggregate([{ $match: { status: 'approved' } }, { $unwind: '$subjects' }, { $group: { _id: '$subjects', n: { $sum: 1 } } }]),
    Exam.aggregate([{ $group: { _id: '$subject', n: { $sum: 1 } } }]),
    Material.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: '$subject', n: { $sum: 1 } } }]),
  ]);
  const by = (arr) => new Map(arr.map((x) => [String(x._id), x.n]));
  const [t, e, m] = [by(tut), by(exams), by(mats)];
  res.json(subjects.map((s) => ({ ...s, active: s.active !== false, tutors: t.get(String(s._id)) || 0, exams: e.get(String(s._id)) || 0, materials: m.get(String(s._id)) || 0 })));
}));

// Bir necha fanni birdan qo'shish. Fakultet va nom bir xil bo'lgan mavjud fanlar o'tkazib yuboriladi.
const addMany = async (items) => {
  const have = new Set((await Subject.find().select('name faculty').lean()).map((s) => `${s.faculty}|${s.name.toLowerCase()}`));
  const fresh = [];
  const skipped = [];
  for (const it of items) {
    const key = `${it.faculty}|${it.name.toLowerCase()}`;
    if (have.has(key)) skipped.push(it.name);
    else { have.add(key); fresh.push(it); }
  }
  if (fresh.length) await Subject.insertMany(fresh);
  return { added: fresh.length, skipped };
};

r.post('/subjects/bulk', wrap(async (req, res) => {
  const { names, faculty, years, category } = z.object({
    names: z.array(z.string().trim().min(2).max(100)).min(1).max(60),
    faculty: z.enum([...FACULTY_KEYS, 'all']),
    years: z.array(z.number().int().min(1).max(4)).min(1),
    category: z.enum(['core', 'extra']).default('core'),
  }).parse(req.body);
  const out = await addMany([...new Set(names)].map((name) => ({ name, faculty, years, category })));
  audit(req, 'subject.bulk', `${out.added} ta fan`, { faculty, skipped: out.skipped.length });
  res.status(201).json(out);
}));

// Hisobotdagi 8 ta namunaviy fan (faqat yo'qlari qo'shiladi)
r.post('/subjects/starter', wrap(async (req, res) => {
  const out = await addMany(STARTER_SUBJECTS());
  audit(req, 'subject.starter', `${out.added} ta namunaviy fan`);
  res.status(201).json(out);
}));

// Fanni arxivlash (talabaga ko'rinmaydi, ma'lumot saqlanadi) yoki qaytarish
r.patch('/subjects/:id/active', wrap(async (req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  const s = await Subject.findByIdAndUpdate(req.params.id, { active }, { new: true });
  if (!s) throw new HttpError(404, 'Fan topilmadi');
  audit(req, active ? 'subject.show' : 'subject.hide', s.name);
  res.json(s);
}));

r.post('/subjects', wrap(async (req, res) => {
  const body = subjectSchema.parse(req.body);
  if (await Subject.exists({ name: new RegExp(`^${escapeRegex(body.name)}$`, 'i'), faculty: body.faculty })) {
    throw new HttpError(409, 'Bu fakultetda shu nomli fan allaqachon bor');
  }
  const s = await Subject.create(body);
  audit(req, 'subject.create', s.name);
  res.status(201).json(s);
}));
r.put('/subjects/:id', wrap(async (req, res) => {
  const s = await Subject.findByIdAndUpdate(req.params.id, subjectSchema.parse(req.body), { new: true });
  if (!s) throw new HttpError(404, 'Fan topilmadi');
  audit(req, 'subject.update', s.name);
  res.json(s);
}));
// Faqat mavzular ro'yxatini yangilash (sillabusdan ommaviy kiritish uchun qulay)
r.put('/subjects/:id/topics', wrap(async (req, res) => {
  const { topics } = z.object({ topics: z.array(z.string().trim().min(1).max(300)).max(80) }).parse(req.body);
  const s = await Subject.findByIdAndUpdate(req.params.id, { topics }, { new: true });
  if (!s) throw new HttpError(404, 'Fan topilmadi');
  audit(req, 'subject.topics', s.name, { n: topics.length });
  res.json(s);
}));
r.delete('/subjects/:id', wrap(async (req, res) => {
  const s = await Subject.findByIdAndDelete(req.params.id);
  await Promise.all([Exam.deleteMany({ subject: req.params.id }), Material.deleteMany({ subject: req.params.id }), Quiz.deleteMany({ subject: req.params.id })]);
  if (s) audit(req, 'subject.delete', s.name);
  res.json({ ok: true });
}));

/* ---------- Nazorat sanalari (o'tganlari ham) ---------- */
const examSchema = z.object({ subject: z.string(), type: z.enum(EXAM_TYPES), date: z.string().datetime(), note: z.string().max(200).optional() });
r.get('/exams', wrap(async (_req, res) => res.json(await Exam.find().populate('subject', 'name faculty').sort({ date: -1 }).limit(500).lean())));
r.post('/exams', wrap(async (req, res) => {
  const e = await Exam.create(examSchema.parse(req.body));
  audit(req, 'exam.create', e._id);
  res.status(201).json(e);
}));
r.put('/exams/:id', wrap(async (req, res) => {
  const e = await Exam.findByIdAndUpdate(req.params.id, { ...examSchema.parse(req.body), reminded: false }, { new: true }); // sana o'zgarsa eslatma qayta yuboriladi
  if (!e) throw new HttpError(404, 'Sana topilmadi');
  audit(req, 'exam.update', e._id);
  res.json(e);
}));
r.delete('/exams/:id', wrap(async (req, res) => {
  await Exam.findByIdAndDelete(req.params.id);
  audit(req, 'exam.delete', req.params.id);
  res.json({ ok: true });
}));

/* ---------- Materiallar ---------- */
r.get('/materials', wrap(async (req, res) => {
  const f = req.query.status ? { status: String(req.query.status) } : {};
  res.json(await Material.find(f).select('-body').populate('subject', 'name').populate('author', 'name telegram').sort({ createdAt: -1 }).limit(300).lean());
}));
// Matnli konspekt (saytda o'qiladi): admin yozadi, darhol tasdiqlanadi
const noteSchema = z.object({
  subject: z.string(),
  title: z.string().trim().min(3).max(140),
  type: z.enum(MATERIAL_TYPES).default('konspekt'),
  body: z.string().trim().min(20).max(100000),
  description: z.string().max(500).optional(),
  order: z.number().int().min(0).max(500).optional(),
});
r.post('/materials', wrap(async (req, res) => {
  const data = noteSchema.parse(req.body);
  if (!(await Subject.exists({ _id: data.subject }))) throw new HttpError(404, 'Fan topilmadi');
  const m = await Material.create({ ...data, url: '', author: req.user._id, status: 'approved' });
  audit(req, 'material.create', m.title);
  notifyNewMaterial(m._id).catch((e) => console.error('[notify material]', e.message));
  res.status(201).json({ _id: m._id, title: m.title });
}));
r.put('/materials/:id', wrap(async (req, res) => {
  const data = noteSchema.partial().omit({ subject: true }).parse(req.body);
  const m = await Material.findByIdAndUpdate(req.params.id, data, { new: true }).select('-body');
  if (!m) throw new HttpError(404, 'Material topilmadi');
  audit(req, 'material.update', m.title);
  res.json(m);
}));
r.patch('/materials/:id', wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(['approved', 'pending']) }).parse(req.body ?? { status: 'approved' });
  const m = await Material.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!m) throw new HttpError(404, 'Material topilmadi');
  audit(req, `material.${status}`, m.title);
  if (status === 'approved') notifyNewMaterial(m._id).catch((e) => console.error('[notify material]', e.message));
  // Talaba yuklagan material birinchi marta tasdiqlansa — muallifga bepul premium kunlar
  const days = getSettings().premium.rewardDays;
  if (status === 'approved' && m.author && days > 0 && String(m.author) !== String(req.user._id)) {
    const rewarded = await Material.findOneAndUpdate({ _id: m._id, premiumRewarded: { $ne: true } }, { $set: { premiumRewarded: true } });
    if (rewarded) {
      await addPremiumDays(m.author, days);
      notifyUser(m.author, `«${m.title}» materialingiz tasdiqlandi. Rahmat! Sizga ${days} kunlik UWEDRepo Premium berildi.`).catch(() => {});
    }
  }
  res.json(m);
}));
r.delete('/materials/:id', wrap(async (req, res) => {
  const m = await Material.findByIdAndDelete(req.params.id);
  if (m) audit(req, 'material.delete', m.title);
  res.json({ ok: true });
}));

/* ---------- Mashq testlari ---------- */
// Yaratish va tahrirlash umumiy /api/quizzes orqali (admin tuzgani darhol tasdiqlanadi); bu yerda moderatsiya
r.get('/quizzes', wrap(async (req, res) => {
  const f = req.query.status ? { status: String(req.query.status) } : {};
  const list = await Quiz.find(f).populate('subject', 'name').populate('author', 'name').sort({ status: 1, updatedAt: -1 }).limit(300).lean();
  res.json(list.map(({ questions, ...q }) => ({ ...q, count: questions.length })));
}));
// Kimlar yechgan: har bir urinish (faqat saytga kirgan talabalarniki saqlanadi) va savollar bo'yicha statistika
async function quizResults(id) {
  const quiz = await Quiz.findById(id).populate('subject', 'name').lean();
  if (!quiz) throw new HttpError(404, 'Test topilmadi');
  const all = await QuizAttempt.find({ quiz: id }).populate('student', 'name telegram phone faculty year role').sort({ createdAt: -1 }).limit(2000).lean();
  const attempts = all.filter((a) => a.student?.role !== 'admin'); // adminlarning sinov urinishlari statistikani buzmasin
  const tries = new Map();
  for (const a of attempts) tries.set(String(a.student?._id), (tries.get(String(a.student?._id)) || 0) + 1);
  // Reyting: har talabaning eng yaxshi urinishi (ko'p ball, teng bo'lsa — tezroq, keyin — oldinroq topshirgan)
  const better = (a, b) => b.score - a.score || (a.durationSec ?? Infinity) - (b.durationSec ?? Infinity) || new Date(a.createdAt) - new Date(b.createdAt);
  const best = new Map();
  for (const a of attempts) {
    const k = String(a.student?._id);
    if (!best.has(k) || better(a, best.get(k)) < 0) best.set(k, a);
  }
  const sorted = [...best.values()].sort(better);
  const wrongOf = (a) => quiz.questions.map((q, i) => (a.answers?.[i] === q.correct ? null : i + 1)).filter(Boolean);
  const row = (a) => ({
    _id: a._id, student: a.student, score: a.score, total: a.total, pct: pct(a), createdAt: a.createdAt, startedAt: a.startedAt,
    durationSec: a.durationSec, late: !!a.late, tries: tries.get(String(a.student?._id)), answers: a.answers || [], wrong: wrongOf(a),
  });
  const ranking = sorted.map(row);
  ranking.forEach((x, i) => {
    const prev = ranking[i - 1];
    x.place = prev && prev.score === x.score && prev.durationSec === x.durationSec ? prev.place : i + 1;
  });
  return {
    quiz: {
      _id: quiz._id, title: quiz.title, subject: quiz.subject, count: quiz.questions.length, attempts: quiz.attempts, timeLimit: quiz.timeLimit || 0, hideReview: !!quiz.hideReview,
      questions: quiz.questions.map((q) => ({ text: q.text, options: q.options, correct: q.correct })),
    },
    summary: { ...quizStats(quiz, attempts), adminAttempts: all.length - attempts.length },
    ranking,
    rows: attempts.map(row),
  };
}
r.get('/quizzes/:id/attempts', wrap(async (req, res) => res.json(await quizResults(req.params.id))));
// Natijalarni tozalash (masalan, sinov urinishlaridan keyin, rasmiy boshlanishdan oldin)
r.delete('/quizzes/:id/attempts', wrap(async (req, res) => {
  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) throw new HttpError(404, 'Test topilmadi');
  const [a] = await Promise.all([QuizAttempt.deleteMany({ quiz: quiz._id }), QuizSession.deleteMany({ quiz: quiz._id })]);
  quiz.attempts = 0;
  await quiz.save();
  audit(req, 'quiz.reset', `${quiz.title} (${quiz._id})`, { deleted: a.deletedCount });
  res.json({ ok: true, deleted: a.deletedCount });
}));
r.get('/quizzes/:id/attempts.csv', wrap(async (req, res) => {
  const { ranking } = await quizResults(req.params.id);
  sendCsv(res, `test-natijalari-${req.params.id}.csv`, toCsv([
    { label: "O'rin", get: (x) => x.place },
    { label: 'Talaba', get: (x) => x.student?.name },
    { label: 'Telegram', get: (x) => x.student?.telegram },
    { label: 'Telefon', get: (x) => x.student?.phone },
    { label: 'Fakultet', get: (x) => x.student?.faculty },
    { label: 'Kurs', get: (x) => x.student?.year },
    { label: 'Ball', get: (x) => x.score },
    { label: 'Jami', get: (x) => x.total },
    { label: 'Foiz', get: (x) => x.pct },
    { label: 'Sarflangan vaqt (daqiqa:soniya)', get: (x) => (x.durationSec == null ? '' : `${Math.floor(x.durationSec / 60)}:${String(x.durationSec % 60).padStart(2, '0')}`) },
    { label: 'Kech topshirilgan', get: (x) => (x.late ? 'ha' : '') },
    { label: 'Xato/javobsiz savollar', get: (x) => x.wrong.join(', ') },
    { label: 'Urinishlar', get: (x) => x.tries },
    { label: 'Boshlagan', get: (x) => x.startedAt },
    { label: 'Topshirgan', get: (x) => x.createdAt },
  ], ranking));
}));
// Testni qadash: saytga kirgan hamma sarlavha ostida ko'radi ('' — olib tashlash)
r.put('/pinned', wrap(async (req, res) => {
  const { quiz } = z.object({ quiz: z.union([z.string().regex(/^[a-f0-9]{24}$/), z.literal('')]) }).parse(req.body);
  if (quiz && !(await Quiz.exists({ _id: quiz, status: 'approved' }))) throw new HttpError(400, "Faqat ko'rinadigan (tasdiqlangan) testni qadash mumkin");
  await saveSettings({ pinnedQuiz: quiz });
  audit(req, quiz ? 'quiz.pin' : 'quiz.unpin', quiz || '-');
  res.json({ pinnedQuiz: quiz });
}));
r.patch('/quizzes/:id', wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(['approved', 'pending', 'hidden']) }).parse(req.body);
  const q = await Quiz.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!q) throw new HttpError(404, 'Test topilmadi');
  audit(req, `quiz.${status}`, q.title);
  if (status === 'approved') notifyNewQuiz(q._id).catch((e) => console.error('[notify quiz]', e.message));
  res.json(q);
}));
r.delete('/quizzes/:id', wrap(async (req, res) => {
  const q = await Quiz.findByIdAndDelete(req.params.id);
  await Promise.all([QuizAttempt.deleteMany({ quiz: req.params.id }), QuizSession.deleteMany({ quiz: req.params.id }), AiExplain.deleteMany({ quiz: req.params.id })]);
  if (q) audit(req, 'quiz.delete', q.title);
  res.json({ ok: true });
}));

export default r;
