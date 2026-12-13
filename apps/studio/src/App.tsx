import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Shell } from './components/Shell';
import { DeskPage } from './pages/Desk';
import { BrandPage } from './pages/Brand';
import { LibraryPage } from './pages/Library';
import { StudioPage } from './pages/Studio';
import { MethodPage } from './pages/Method';

export default function App() {
  return (
    <HashRouter>
      <AppProvider>
        <Shell>
          <Routes>
            <Route path="/" element={<DeskPage />} />
            <Route path="/brand" element={<BrandPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/studio" element={<StudioPage />} />
            <Route path="/method" element={<MethodPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      </AppProvider>
    </HashRouter>
  );
}
