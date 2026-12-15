import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { MatchesPage } from './pages/MatchesPage';
import { TrainingPage } from './pages/TrainingPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { ReportPage } from './pages/ReportPage';
import { TelemetryPage } from './pages/TelemetryPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';

function AppRouter() {
  const { loading, route } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300 text-sm">
        正在加载球析本地数据库...
      </div>
    );
  }

  return (
    <Layout>
      {route === 'dashboard' && <DashboardPage />}
      {route === 'matches' && <MatchesPage />}
      {route === 'training' && <TrainingPage />}
      {route === 'analysis' && <AnalysisPage />}
      {route === 'report' && <ReportPage />}
      {route === 'telemetry' && <TelemetryPage />}
      {route === 'profile' && <ProfilePage />}
      {route === 'settings' && <SettingsPage />}
    </Layout>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}

export default App;
