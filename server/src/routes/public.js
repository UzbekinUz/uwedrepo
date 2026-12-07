import { Router } from 'express';
import { z } from 'zod';
import { Survey, Visit, Subject, Tutor, Material, Exam, Quiz } from '../models/index.js';
import { wrap } from '../middleware/util.js';
import { getSettings } from '../settings.js';
import { FACULTY_KEYS } from '../data/meta.js';

const r = Router();

// Bosh sahifadagi haqiqiy raqamlar (to'qilgan emas): faqat ommaviy ko'rinadigan narsalar sanaladi
r.get(
  '/stats',
  wrap(async (_req, res) => {
    const [subjects, tutors, materials, exams, quizzes] = await Promise.all([
      Subject.countDocuments({ active: { $ne: false } }),
      Tutor.countDocuments({ status: 'approved' }),
      Material.countDocuments({ status: 'approved' }),
      Exam.countDocuments({ date: { $gte: new Date() } }),
      Quiz.countDocuments({ status: 'approved' }),
    ]);
    res.json({ subjects, tutors, materials, exams, quizzes });
  })
);

// Qadalgan test: sarlavha ostidagi chiziq va bosh sahifadagi karta uchun (faqat qisqa ma'lumot)
r.get(
  '/pinned',
  wrap(async (_req, res) => {
    const id = getSettings().pinnedQuiz;
    const q = id ? await Quiz.findOne({ _id: id, status: 'approved' }).select('title description opensAt timeLimit singleAttempt questions._id').populate('subject', 'name').lean() : null;
    res.json(q ? { _id: q._id, title: q.title, description: q.description, opensAt: q.opensAt || null, timeLimit: q.timeLimit || 0, singleAttempt: !!q.singleAttempt, count: q.questions.length, subject: q.subject?.name || '' } : null);
  })
);

// Ro'yxatdan o'tish sahifasi uchun: tanlangan kursda nima borligi (kirmasdan ochiq, faqat sonlar)
r.get(
  '/preview',
  wrap(async (req, res) => {
    const { faculty, year } = z.object({ faculty: z.enum(FACULTY_KEYS), year: z.coerce.number().int().min(1).max(4) }).parse(req.query);
    const subs = await Subject.find({ active: { $ne: false }, faculty: { $in: [faculty, 'all'] }, years: year }).select('_id').lean();
    const ids = subs.map((s) => s._id);
    const now = new Date();
    const [tutors, quizzes, exam, soon] = await Promise.all([
      Tutor.countDocuments({ status: 'approved', subjects: { $in: ids } }),
      Quiz.countDocuments({ status: 'approved', subject: { $in: ids } }),
      Exam.findOne({ subject: { $in: ids }, date: { $gte: now } }).sort({ date: 1 }).populate('subject', 'name').lean(),
      Quiz.findOne({ status: 'approved', subject: { $in: ids }, opensAt: { $gt: now } }).sort({ opensAt: 1 }).select('title opensAt').lean(),
    ]);
    res.json({
      subjects: ids.length,
      tutors,
      quizzes,
      nextExam: exam ? { date: exam.date, type: exam.type, subject: exam.subject?.name } : null,
      nextQuiz: soon ? { title: soon.title, opensAt: soon.opensAt } : null,
    });
  })
);

// Pilot ko'rsatkichi "saytga kirganlar": anonim sessiya identifikatori bo'yicha
r.post(
  '/track',
  wrap(async (req, res) => {
    const { sid, path, ref } = z.object({ sid: z.string().min(8).max(64), path: z.string().max(200), ref: z.string().max(40).regex(/^[\w.-]*$/).optional() }).parse(req.body);
    await Visit.create({ sid, path, ref: ref || undefined });
    res.status(204).end();
  })
);

const NEEDS = ['IELTS', 'Matematika', 'Iqtisodiyot fanlari', 'Rus tili', 'Dasturlash', 'Imtihonga tayyorgarlik', 'Grantlar'];

r.post(
  '/survey',
  wrap(async (req, res) => {
    const d = z
      .object({
        role: z.enum(['student', 'tutor']),
        faculty: z.enum(FACULTY_KEYS).optional(),
        year: z.number().int().min(1).max(4).optional(),
        searchHoursPerWeek: z.number().min(0).max(80).optional(),
        trustReviews: z.number().int().min(1).max(5).optional(),
        willingToPay: z.boolean().optional(),
        monthlyBudget: z.number().min(0).max(10_000_000).optional(),
        tutorInterest: z.boolean().optional(),
        needs: z.array(z.string().max(60)).max(10).optional(),
        comment: z.string().max(800).optional(),
      })
      .parse(req.body);
    await Survey.create(d);
    res.status(201).json({ ok: true });
  })
);

r.get('/survey/options', (_req, res) => res.json({ needs: NEEDS }));

export default r;
