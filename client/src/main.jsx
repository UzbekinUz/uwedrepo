import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/inter';
import './index.css';
import { Loading } from './ui.jsx';
import Landing from './pages/Landing.jsx';
import Privacy from './pages/Privacy.jsx';

// Mini App va panel alohida yuklanadi: mijoz panel kodini yuklamaydi
const MiniApp = lazy(() => import('./miniapp/MiniApp.jsx'));
const Panel = lazy(() => import('./panel/Panel.jsx'));

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/app/*" element={<MiniApp />} />
        <Route path="/panel/*" element={<Panel />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);
