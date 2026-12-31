import React, { Suspense, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AtlasProvider, useAtlas } from './context/AtlasContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { PokedexPage } from './pages/PokedexPage';
import { PokemonDetailPage } from './pages/PokemonDetailPage';
import { BossesPage } from './pages/BossesPage';
import { LocationsPage } from './pages/LocationsPage';
import { ItemsPage } from './pages/ItemsPage';
import { AbilityDetailPage, MoveDetailPage, MovesAbilitiesPage } from './pages/MovesAbilitiesPage';
import { WonderEggsPage } from './pages/WonderEggsPage';
import { GuidesPage } from './pages/GuidesPage';
import { TrackerPage } from './pages/TrackerPage';

const CalcPage = React.lazy(() => import('./pages/CalcPage').then((m) => ({ default: m.CalcPage })));

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
};

class CalcErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err?.message || 'Unexpected calculator error.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="surface rounded-2xl p-8 max-w-lg mx-auto text-center space-y-3 mt-8">
          <h2 className="text-lg font-extrabold text-red-500">Battle Calculator encountered an error</h2>
          <p className="text-xs text-[var(--text-secondary)] font-mono-num">{this.state.message}</p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-[var(--accent)] text-white cursor-pointer hover:opacity-90"
            >
              Retry
            </button>
            <a
              href="#/bosses"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              Back to Bosses
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AppRoutes: React.FC = () => {
  const { loading, error } = useAtlas();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--bg-page)] text-[var(--text-primary)]">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
        <p className="text-sm font-medium text-[var(--text-secondary)]">Loading Radical Red v4.1 Atlas...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="surface rounded-2xl p-6 max-w-md text-center space-y-2">
          <h1 className="text-lg font-bold text-red-500">Failed to load Atlas data</h1>
          <p className="text-xs text-[var(--text-secondary)]">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/pokedex" element={<PokedexPage />} />
        <Route path="/pokedex/:id" element={<PokemonDetailPage />} />
        <Route path="/bosses" element={<BossesPage />} />
        <Route path="/bosses/:id" element={<BossesPage />} />
        <Route
          path="/calc"
          element={
            <CalcErrorBoundary>
              <Suspense fallback={<div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" /></div>}>
                <CalcPage />
              </Suspense>
            </CalcErrorBoundary>
          }
        />
        <Route
          path="/calc/:bossId"
          element={
            <CalcErrorBoundary>
              <Suspense fallback={<div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" /></div>}>
                <CalcPage />
              </Suspense>
            </CalcErrorBoundary>
          }
        />
        <Route path="/locations" element={<LocationsPage />} />
        <Route path="/locations/:name" element={<LocationsPage />} />
        <Route path="/items" element={<ItemsPage />} />
        <Route path="/moves" element={<MovesAbilitiesPage view="moves" />} />
        <Route path="/moves/:id" element={<MoveDetailPage />} />
        <Route path="/abilities" element={<MovesAbilitiesPage view="abilities" />} />
        <Route path="/abilities/:id" element={<AbilityDetailPage />} />
        <Route path="/eggs" element={<WonderEggsPage />} />
        <Route path="/guides" element={<GuidesPage />} />
        <Route path="/tracker" element={<TrackerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
};

export function App() {
  return (
    <AtlasProvider>
      <HashRouter>
        <ScrollToTop />
        <AppRoutes />
      </HashRouter>
    </AtlasProvider>
  );
}

export default App;
