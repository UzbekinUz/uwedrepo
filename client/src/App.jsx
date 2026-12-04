import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import { useApp } from './context/App.jsx';
import Layout from './components/Layout.jsx';
import { Spinner } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Subjects from './pages/Subjects.jsx';
import SubjectDetail from './pages/SubjectDetail.jsx';
import Tutors from './pages/Tutors.jsx';
import TutorDetail from './pages/TutorDetail.jsx';
import Calendar from './pages/Calendar.jsx';
import Materials from './pages/Materials.jsx';
import Quiz from './pages/Quiz.jsx';
import Quizzes from './pages/Quizzes.jsx';
import MaterialView from './pages/MaterialView.jsx';
import { FullName, Login, Register } from './pages/Auth.jsx';
import MyLessons from './pages/MyLessons.jsx';
import TutorDashboard from './pages/TutorDashboard.jsx';
import Pay from './pages/Pay.jsx';
import Premium from './pages/Premium.jsx';
import Mistakes from './pages/Mistakes.jsx';
import Kabinet from './pages/Kabinet.jsx';
// Admin kodi faqat adminlar ochganda yuklanadi (ommaviy sahifa yengil qoladi)
const Admin = lazy(() => import('./pages/admin/index.jsx'));
import Survey from './pages/Survey.jsx';
import { t } from './lib/i18n.js';

function Guard({ role, children }) {
  const { user, ready } = useApp();
  const loc = useLocation();
  if (!ready) return <Spinner />;
  // Mehmonni ro'yxatdan o'tishga yuboramiz; kirgach o'zi ochgan sahifaga qaytadi
  if (!user) return <Navigate to="/register" state={{ from: loc.pathname + loc.search + loc.hash }} replace />;
  // To'liq F.I.Sh. kiritilmagan bo'lsa, avval shuni so'raymiz
  if (!user.nameDone && loc.pathname !== '/full-name') return <Navigate to="/full-name" state={{ from: loc.pathname + loc.search + loc.hash }} replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

function ScrollTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    // "/#qanday" kabi havolalar: sahifa chizilgach kerakli bo'limga siljiydi
    if (hash) {
      const id = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 150);
      return () => clearTimeout(id);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const { ready, lang } = useApp();
  if (!ready) return <Spinner />;
  return (
    <div key={lang}>
      <ScrollTop />
      <Routes>
        <Route element={<Layout />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          {/* Qolgan barcha sahifalar faqat ro'yxatdan o'tganlarga ochiq */}
          <Route element={<Guard><Outlet /></Guard>}>
            <Route path="full-name" element={<FullName />} />
            <Route index element={<Home />} />
            <Route path="subjects" element={<Subjects />} />
            <Route path="subjects/:id" element={<SubjectDetail />} />
            <Route path="tutors" element={<Tutors />} />
            <Route path="tutors/:id" element={<TutorDetail />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="materials" element={<Materials />} />
            <Route path="materials/:id" element={<MaterialView />} />
            <Route path="quizzes" element={<Quizzes />} />
            <Route path="quizzes/:id" element={<Quiz />} />
            <Route path="survey" element={<Survey />} />
            <Route path="my" element={<MyLessons />} />
            <Route path="kabinet" element={<Kabinet />} />
            <Route path="tutor" element={<TutorDashboard />} />
            <Route path="pay/:id" element={<Pay />} />
            <Route path="premium" element={<Premium />} />
            <Route path="mistakes" element={<Mistakes />} />
            <Route path="admin" element={<Guard role="admin"><Suspense fallback={<Spinner />}><Admin /></Suspense></Guard>} />
            <Route path="*" element={<div className="py-20 text-center text-slate-500">{t('Sahifa topilmadi')}</div>} />
          </Route>
        </Route>
      </Routes>
    </div>
  );
}
