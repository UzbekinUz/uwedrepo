import { Router } from 'express';
import mongoose from 'mongoose';
import { Subject, Exam, Material, Quiz, QuizAttempt, QuizSession, Booking, User } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { wrap, HttpError } from '../middleware/util.js';
import { isPremium } from '../premium.js';
import { FACULTY_KEYS } from '../data/meta.js';

const r = Router();
r.use(requireAuth);

export const MAX_FOLLOWS = 30;
const DAY = 86400e3;

/* ---------- Fanni kuzatish ---------- */

async function activeSubject(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Fan topilmadi');
  const s = await Subject.findOne({ _id: id, active: { $ne: false } }).select('_id').lean();
  if (!s) throw new HttpError(404, 'Fan topilmadi');
  return s._id;
}

r.put(
  '/follows/:subjectId',
  wrap(async (req, res) => {
    const id = await activeSubject(req.params.subjectId);
    // Chegara atomar tekshiriladi: ikki tab bir vaqtda bosilsa ham 30 tadan oshmaydi
    const u = await User.findOneAndUpdate(
      { _id: req.user._id, $or: [{ followedSubjects: id }, { [`followedSubjects.${MAX_FOLLOWS - 1}`]: { $exists: false } }] },
      { $addToSet: { followedSubjects: id } },
      { new: true }
    ).select('followedSubjects');
    if (!u) throw new HttpError(409, `Ko'pi bilan ${MAX_FOLLOWS} ta fanni kuzatish mumkin`);
    res.json({ followedSubjects: u.followedSubjects.map(String) });
  })
);

r.delete(
  '/follows/:subjectId',
  wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.subjectId)) throw new HttpError(404, 'Fan topilmadi');
    const u = await User.findByIdAndUpdate(req.user._id, { $pull: { followedSubjects: req.params.subjectId } }, { new: true }).select('followedSubjects');
    res.json({ followedSubjects: u.followedSubjects.map(String) });
  })
);

/* ---------- Shaxsiy kabinet ---------- */

/** Talabaning kursi: so'rovdagi tanlov (saytdagi fakultet/kurs tanlovi), bo'lmasa profildagisi */
function courseOf(req) {
  const faculty = FACULTY_KEYS.includes(req.query.faculty) ? req.query.faculty : req.user.faculty;
  const year = Number(req.query.year) >= 1 && Number(req.query.year) <= 4 ? Number(req.query.year) : req.user.year;
  return faculty && year ? { faculty, year } : null;
}

/** Oxirgi urinishdagi xato savollar soni (Mening xatolarim sahifasi bilan bir xil hisob) */
function countMistakes(latest, quizzes) {
  let n = 0;
  for (const q of quizzes) {
    if (q.hideReview) continue;
    const a = latest.get(String(q._id));
    if (!a) continue;
    q.questions.forEach((x, i) => { if ((a.answers?.[i] ?? -1) !== x.correct) n++; });
  }
  return n;
}

r.get(
  '/dashboard',
  wrap(async (req, res) => {
    const now = new Date();
    const course = courseOf(req);
    const followedIds = (req.user.followedSubjects || []).map(String);

    const courseSubjects = course
      ? await Subject.find({ active: { $ne: false }, faculty: { $in: [course.faculty, 'all'] }, years: course.year, category: { $ne: 'extra' } }).select('name').lean()
      : [];

    const attempts = await QuizAttempt.find({ student: req.user._id }).select('quiz answers score total createdAt').sort({ createdAt: -1 }).limit(1000).lean();
    const latest = new Map();
    const best = new Map(); // quizId -> eng yaxshi natija (0..1)
    for (const a of attempts) {
      const k = String(a.quiz);
      if (!latest.has(k)) latest.set(k, a);
      const share = a.total ? a.score / a.total : 0;
      if (!best.has(k) || share > best.get(k)) best.set(k, share);
    }
    const attemptedQuizzes = latest.size
      ? await Quiz.find({ _id: { $in: [...latest.keys()] }, status: 'approved' }).select('subject title hideReview questions.correct').populate('subject', 'name active').lean()
      : [];

    // Tayyorlik: kursdagi, kuzatilayotgan va yechilgan fanlar bo'yicha
    const subjectIds = new Set([...courseSubjects.map((s) => String(s._id)), ...followedIds, ...attemptedQuizzes.map((q) => String(q.subject?._id)).filter(Boolean)]);
    const quizzes = await Quiz.find({ subject: { $in: [...subjectIds] }, status: 'approved', $or: [{ opensAt: null }, { opensAt: { $lte: now } }] })
      .select('subject')
      .populate('subject', 'name active')
      .lean();
    const bySubject = new Map();
    for (const q of quizzes) {
      if (!q.subject || q.subject.active === false) continue;
      const k = String(q.subject._id);
      const row = bySubject.get(k) || { subject: { _id: q.subject._id, name: q.subject.name }, total: 0, attempted: 0, sum: 0 };
      row.total++;
      if (best.has(String(q._id))) { row.attempted++; row.sum += best.get(String(q._id)); }
      bySubject.set(k, row);
    }
    const readiness = [...bySubject.values()]
      .map(({ sum, ...row }) => ({ ...row, percent: Math.round((sum / row.total) * 100) }))
      .sort((a, b) => b.attempted - a.attempted || a.subject.name.localeCompare(b.subject.name))
      .slice(0, 8);

    // Davom ettirish: tugallanmagan (vaqti o'tmagan) test, bo'lmasa oxirgi yechilgan test
    let openSession = null;
    const s = await QuizSession.findOne({ student: req.user._id, done: false, startedAt: { $gte: new Date(now - DAY) } })
      .sort({ startedAt: -1 })
      .populate({ path: 'quiz', select: 'title timeLimit status subject', populate: { path: 'subject', select: 'name' } })
      .lean();
    if (s?.quiz && s.quiz.status === 'approved') {
      const until = s.quiz.timeLimit ? new Date(new Date(s.startedAt).getTime() + s.quiz.timeLimit * 60e3) : null;
      if (!until || until > now) openSession = { quiz: { _id: s.quiz._id, title: s.quiz.title }, subject: s.quiz.subject ? { _id: s.quiz.subject._id, name: s.quiz.subject.name } : null, startedAt: s.startedAt, until };
    }
    const last = attempts[0];
    const lastQuiz = last && attemptedQuizzes.find((q) => String(q._id) === String(last.quiz));
    const lastAttempt = lastQuiz
      ? { quiz: { _id: lastQuiz._id, title: lastQuiz.title }, subject: lastQuiz.subject ? { _id: lastQuiz.subject._id, name: lastQuiz.subject.name } : null, score: last.score, total: last.total, at: last.createdAt }
      : null;

    const examSubjects = [...new Set([...courseSubjects.map((x) => String(x._id)), ...followedIds])];
    const [exams, lessons, lessonCount, followed, fresh] = await Promise.all([
      Exam.find({ subject: { $in: examSubjects }, date: { $gte: new Date(now - DAY) } }).populate('subject', 'name active').sort({ date: 1 }).limit(6).lean(),
      Booking.find({ student: req.user._id, status: { $in: ['pending', 'confirmed', 'paid'] }, startsAt: { $gte: new Date(now - 2 * 3600e3) } })
        .select('startsAt status durationMin subject tutor')
        .populate('subject', 'name')
        .populate({ path: 'tutor', select: 'user', populate: { path: 'user', select: 'name' } })
        .sort({ startsAt: 1 })
        .limit(3)
        .lean(),
      Booking.countDocuments({ student: req.user._id, status: { $in: ['pending', 'confirmed', 'paid'] }, startsAt: { $gte: new Date(now - 2 * 3600e3) } }),
      Subject.find({ _id: { $in: followedIds }, active: { $ne: false } }).select('name').sort({ name: 1 }).lean(),
      Material.aggregate([
        { $match: { subject: { $in: followedIds.map((id) => new mongoose.Types.ObjectId(id)) }, status: 'approved', createdAt: { $gte: new Date(now - 14 * DAY) } } },
        { $group: { _id: '$subject', n: { $sum: 1 } } },
      ]),
    ]);
    const freshMap = new Map(fresh.map((x) => [String(x._id), x.n]));

    res.json({
      course,
      premium: isPremium(req.user),
      exams: exams.filter((e) => e.subject && e.subject.active !== false).slice(0, 4).map((e) => ({ _id: e._id, type: e.type, date: e.date, note: e.note, subject: { _id: e.subject._id, name: e.subject.name } })),
      readiness,
      openSession,
      lastAttempt,
      mistakes: countMistakes(latest, attemptedQuizzes),
      lessons: lessons.map((b) => ({ _id: b._id, startsAt: b.startsAt, status: b.status, durationMin: b.durationMin, subject: b.subject?.name || '', tutor: b.tutor?.user?.name || '' })),
      lessonCount,
      followed: followed.map((x) => ({ _id: x._id, name: x.name, newMaterials: freshMap.get(String(x._id)) || 0 })),
    });
  })
);

export default r;
