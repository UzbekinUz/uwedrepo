import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Spinner, ErrorBox } from '../../components/ui.jsx';
import QuizEditor from '../../components/QuizEditor.jsx';
import { useApp } from '../../context/App.jsx';
import { Chip, CsvButton, Section, Stat, StatGrid, Table, dateTime, useAct, useFetch } from './kit.jsx';

const mmss = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };
const L = 'ABCDEF';

/** Talabaning javoblari: faqat xato va javobsiz savollar, uning javobi va to'g'ri javob bilan */
function Answers({ quiz, answers }) {
  const bad = quiz.questions.map((q, i) => ({ q, i, a: answers[i] ?? -1 })).filter((x) => x.a !== x.q.correct);
  if (!bad.length) return <p className="p-2 text-sm font-semibold text-emerald-700">Barcha savollarga to'g'ri javob bergan.</p>;
  return (
    <ol className="space-y-3 p-2">
      {bad.map(({ q, i, a }) => (
        <li key={i} className="text-sm">
          <p className="font-semibold text-slate-900">{i + 1}. {q.text}</p>
          <p className={a < 0 ? 'text-amber-700' : 'text-red-700'}>✕ Talaba javobi: {a < 0 ? 'javob bermagan' : `${L[a]}) ${q.options[a]}`}</p>
          <p className="text-emerald-700">✓ To'g'ri javob: {L[q.correct]}) {q.options[q.correct]}</p>
        </li>
      ))}
    </ol>
  );
}

/** Barcha natijalarni o'chirish: test rasmiy boshlanishidan oldin sinov urinishlarini tozalash uchun */
function ResetResults({ id, count }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!count) return null;
  const run = async () => {
    if (!window.confirm(`Bu testning barcha natijalari (${count} ta urinish) butunlay o'chiriladi. Talabalar testni qaytadan yecha oladi. Davom etilsinmi?`)) return;
    setBusy(true);
    try { const r = await api(`/admin/quizzes/${id}/attempts`, { method: 'DELETE' }); setMsg(`${r.deleted} ta natija o'chirildi. Sahifani yangilang.`); } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn-ghost btn-sm text-red-700" onClick={run} disabled={busy}>Barcha natijalarni o'chirish</button>
      {msg && <span className="text-sm font-medium text-slate-700">{msg}</span>}
    </div>
  );
}

/** Bitta test natijalari: kimlar yechgan, o'rtacha ball, qaysi savolda ko'p xato qilinadi */
function Results({ id, onBack }) {
  const { meta } = useApp();
  const { data, loading, error } = useFetch(`/admin/quizzes/${id}/attempts`);
  const [openRow, setOpenRow] = useState(null);
  const fac = (k) => meta.faculties.find((f) => f.key === k)?.name || '—';
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const { quiz, rows, ranking = [] } = data;
  const timed = rows.filter((x) => x.durationSec != null);
  const summary = { ...data.summary, avgSec: timed.length ? Math.round(timed.reduce((a, x) => a + x.durationSec, 0) / timed.length) : null };
  const anon = Math.max(0, quiz.attempts - summary.saved - (summary.adminAttempts || 0));
  return (
    <Section title={`Natijalar: ${quiz.title}`}
      actions={<><CsvButton path={`/admin/quizzes/${id}/attempts.csv`} name="test-natijalari.csv" /><button className="btn-ghost btn-sm" onClick={onBack}>← Testlar ro'yxati</button></>}
      intro={<p>Saytga kirgan talabalarning har bir urinishi saqlanadi. Kirmasdan yechganlar faqat umumiy sonda hisoblanadi{anon ? ` (hozir ${anon} ta)` : ''}. Pastdagi savollar ro'yxati qaysi mavzuda talabalar ko'p xato qilayotganini ko'rsatadi: o'sha mavzu bo'yicha repetitorlarga e'lon berish yoki material qo'shish foydali.</p>}>
      <StatGrid>
        <Stat label="Jami yechilgan" value={quiz.attempts} hint={`${quiz.subject?.name || ''} · ${quiz.count} ta savol`} />
        <Stat label="Talabalar" value={summary.students} hint="saytga kirib yechganlar" />
        <Stat label="O'rtacha natija" value={summary.avgPct == null ? '—' : `${summary.avgPct}%`} />
        {quiz.timeLimit > 0 && <Stat label="Vaqt chegarasi" value={`${quiz.timeLimit} daq.`} hint={summary.avgSec != null ? `o'rtacha sarflangan: ${mmss(summary.avgSec)}` : undefined} />}
        <Stat label="Kirmasdan yechganlar" value={anon} hint={summary.adminAttempts ? `admin sinovlari hisobga olinmadi: ${summary.adminAttempts}` : undefined} />
      </StatGrid>
      <ResetResults id={quiz._id} count={rows.length + summary.adminAttempts} />
      <h3 className="text-xl font-extrabold">Reyting</h3>
      <p className="text-sm text-slate-600">Har bir talabaning eng yaxshi urinishi. Ball teng bo'lsa, tezroq yechgan yuqorida turadi. Qaysi savollarda xato qilganini ko'rish uchun qatorni bosing.</p>
      <Table head={["O'rin", 'Talaba', 'Fakultet, kurs', 'Natija', 'Sarflangan vaqt', 'Xato savollar', 'Urinishlar', 'Topshirgan']} empty={!ranking.length && "Hali saytga kirgan talabalardan hech kim yechmagan."}>
        {ranking.map((x) => (
          <Fragment key={x._id}>
            <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenRow(openRow === x._id ? null : x._id)}>
              <td className="whitespace-nowrap text-lg font-extrabold">{MEDAL[x.place] || ''} {x.place}</td>
              <td><b>{x.student?.name || "O'chirilgan foydalanuvchi"}</b>{x.student?.telegram && <span className="block text-xs text-slate-500">{x.student.telegram}</span>}</td>
              <td>{x.student?.faculty ? `${fac(x.student.faculty)}, ${x.student.year || '?'}-kurs` : '—'}</td>
              <td><Chip tone={x.pct >= 80 ? 'green' : x.pct >= 50 ? 'amber' : 'red'}>{x.score} / {x.total} · {x.pct}%</Chip></td>
              <td className="whitespace-nowrap">{x.durationSec == null ? '—' : mmss(x.durationSec)}{x.late && <span className="block text-xs font-semibold text-red-700">vaqtdan kech topshirgan</span>}</td>
              <td className="min-w-[8rem]">{x.wrong.length ? <span className="text-sm">{x.wrong.join(', ')}</span> : <span className="text-sm font-semibold text-emerald-700">xatosiz</span>}<span className="block text-xs font-semibold text-brand-700">{openRow === x._id ? 'yopish ▲' : 'batafsil ▼'}</span></td>
              <td>{x.tries}</td>
              <td className="whitespace-nowrap">{dateTime(x.createdAt)}</td>
            </tr>
            {openRow === x._id && (
              <tr><td colSpan={8} className="bg-slate-50"><Answers quiz={quiz} answers={x.answers} /></td></tr>
            )}
          </Fragment>
        ))}
      </Table>
      {summary.saved > 0 && (
        <div className="space-y-2 glass p-5">
          <h3 className="text-xl font-extrabold">Savollar bo'yicha: necha foiz to'g'ri javob berdi</h3>
          {summary.questions.map((q, i) => (
            <div key={i} className="flex items-center gap-3 text-sm">
              <span className="w-8 shrink-0 font-bold text-slate-500">{i + 1}.</span>
              <span className="min-w-0 flex-1 truncate" title={q.text}>{q.text}</span>
              <span className="h-2 w-32 shrink-0 bg-slate-100"><span className={`block h-2 ${q.rightPct >= 70 ? 'bg-emerald-500' : q.rightPct >= 40 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${q.rightPct}%` }} /></span>
              <b className="w-12 shrink-0 text-right">{q.rightPct}%</b>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

const TONE = { pending: ['amber', 'Kutilmoqda'], approved: ['green', "Ko'rinadi"], hidden: ['slate', 'Yashirilgan'] };

export default function Quizzes() {
  const [status, setStatus] = useState('');
  const [n, setN] = useState(0);
  const [edit, setEdit] = useState(null); // null | 'new' | to'liq test
  const [results, setResults] = useState(null); // natijasi ko'rilayotgan test id
  const { data, loading } = useFetch(`/admin/quizzes${status ? `?status=${status}` : ''}`, [n]);
  const subjects = useFetch('/admin/subjects');
  const { run, err, msg } = useAct();
  const reload = () => setN((x) => x + 1);
  const setSt = (id, s) => run(async () => { await api(`/admin/quizzes/${id}`, { method: 'PATCH', body: { status: s } }); reload(); });
  const pinnedNow = useFetch('/pinned', [n]);
  const pinned = pinnedNow.data?._id || '';
  const pin = (id) => run(async () => { await api('/admin/pinned', { method: 'PUT', body: { quiz: id } }); reload(); }, id ? "Test qadaldi: saytga kirgan hamma uni tepada ko'radi" : 'Qadash olib tashlandi');
  const del = (q) => window.confirm(`«${q.title}» testi, uning natijalari va AI izohlari o'chiriladi. Davom etasizmi?`) && run(async () => { await api(`/admin/quizzes/${q._id}`, { method: 'DELETE' }); reload(); }, "O'chirildi");
  const open = (id) => run(async () => setEdit(await api(`/quizzes/${id}/full`)));

  if (results) return <Results id={results} onBack={() => setResults(null)} />;
  if (edit) {
    if (subjects.loading) return <Spinner />;
    return (
      <Section title={edit === 'new' ? 'Yangi test' : 'Testni tahrirlash'}>
        <QuizEditor subjects={(subjects.data || []).filter((s) => s.active)} initial={edit === 'new' ? null : edit} onSaved={() => { setEdit(null); reload(); }} onCancel={() => setEdit(null)} />
      </Section>
    );
  }

  return (
    <Section title="Mashq testlari"
      actions={<button className="btn-primary btn-sm" onClick={() => setEdit('new')}>+ Yangi test</button>}
      intro={<>
        <p>Talabalar fan sahifasidagi «Testlar» bo'limida mashq testlarini yechadi va natijani darhol ko'radi. Xato javob yonida <b>«Nega noto'g'ri?»</b> tugmasi AI izohini beradi (Sozlamalarda yoqiladi), natija ostida esa shu fan repetitorlari chiqadi.</p>
        <p>Siz tuzgan test darhol ko'rinadi. <b>Repetitor tuzgan yoki tahrirlagan test «Kutilmoqda»</b> holatiga tushadi: javoblari to'g'riligini tekshirib, «Tasdiqlash»ni bosing. Rasmiy imtihon variantlarini emas, o'xshash mashq savollarini joylang.</p>
      </>}>
      <div className="chip-row">
        {[['', 'Hammasi'], ['pending', 'Kutilmoqda'], ['approved', "Ko'rinadi"], ['hidden', 'Yashirilgan']].map(([k, l]) => (
          <button key={k} className={`choice ${status === k ? 'choice-on' : ''}`} onClick={() => setStatus(k)}>{l}</button>
        ))}
      </div>
      <ErrorBox error={err} />{msg && <p className="text-sm font-medium text-emerald-700">{msg}</p>}
      {loading ? <Spinner /> : (
        <Table head={['Test', 'Fan', 'Muallif', 'Savollar', 'Yechilgan', 'Holat', '']} empty={!data?.length && "Hozircha test yo'q. «+ Yangi test» tugmasi bilan birinchisini qo'shing."}>
          {data?.map((q) => (
            <tr key={q._id}>
              <td><Link to={`/quizzes/${q._id}`} className="font-semibold text-brand-700 hover:underline">{q.title}</Link></td>
              <td>{q.subject?.name || '—'}</td>
              <td>{q.author?.name || '—'}{q.byTutor && <span className="block text-xs text-slate-500">repetitor</span>}</td>
              <td>{q.count}{q.timeLimit > 0 && <span className="block text-xs text-slate-500">⏱ {q.timeLimit} daq.{q.hideReview ? ' · tahlil yopiq' : ''}</span>}{q.singleAttempt && <span className="block text-xs text-slate-500">1 marta</span>}</td>
              <td>{q.attempts}</td>
              <td><Chip tone={TONE[q.status][0]}>{TONE[q.status][1]}</Chip></td>
              <td className="whitespace-nowrap">
                <div className="flex flex-wrap gap-1.5">
                  {q.status !== 'approved' && <button className="btn-primary btn-sm" onClick={() => setSt(q._id, 'approved')}>Tasdiqlash</button>}
                  {q.status === 'approved' && <button className="btn-ghost btn-sm" onClick={() => setSt(q._id, 'hidden')}>Yashirish</button>}
                  {q.status === 'approved' && <button className={`btn-sm btn ${pinned === q._id ? 'bg-amber-300 text-amber-950 hover:bg-amber-200' : 'btn-ghost'}`} onClick={() => pin(pinned === q._id ? '' : q._id)}>{pinned === q._id ? '📌 Qadalgan · olib tashlash' : '📌 Qadash'}</button>}
                  <button className="btn-ghost btn-sm" onClick={() => setResults(q._id)}>Natijalar</button>
                  <button className="btn-ghost btn-sm" onClick={() => open(q._id)}>Tahrirlash</button>
                  <button className="btn-ghost btn-sm text-red-700" onClick={() => del(q)}>O'chirish</button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Section>
  );
}
