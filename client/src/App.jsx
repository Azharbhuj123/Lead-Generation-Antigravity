import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './hooks/queryKeys';
import './App.css';
import Sidebar from './components/Sidebar';
import Icon from './components/ui/Icon';
import DashboardPanel from './components/panels/DashboardPanel';
import LeadsPanel from './components/panels/LeadsPanel';
import OutreachPanel from './components/panels/OutreachPanel';
import ContentPanel from './components/panels/ContentPanel';
import OffersPanel from './components/panels/OffersPanel';
import TrackerPanel from './components/panels/TrackerPanel';
import SettingsPanel from './components/panels/SettingsPanel';
import OnboardingScreen from './components/onboarding/OnboardingScreen';
import AiResponseModal from './components/AiResponseModal';
import { useOnboarding } from './hooks/useOnboarding';
import AuthScreen from './components/auth/AuthScreen';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { setDocumentTitle } from './utils/pageTitle';

const PANELS = {
  dashboard: DashboardPanel,
  leads: LeadsPanel,
  outreach: OutreachPanel,
  content: ContentPanel,
  offers: OffersPanel,
  tracker: TrackerPanel,
  settings: SettingsPanel,
};

function AppShell() {
  const {
    activeTab,
    setActiveTab,
    state,
    aiReady,
    aiProvider,
    aiModal,
    closeAiModal,
    settingsLoading,
  } = useApp();
  const { needsOnboarding, showMobileSetupHint } = useOnboarding();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    closeMenu();
  }, [activeTab, closeMenu]);

  useEffect(() => {
    setDocumentTitle(activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeMenu();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, closeMenu]);

  if (!settingsLoading && needsOnboarding) {
    return <OnboardingScreen />;
  }

  return (
    <div className="app">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <button
        type="button"
        className="menu-toggle"
        aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={menuOpen}
        aria-controls="app-sidebar"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <Icon name={menuOpen ? 'x' : 'menu'} size={20} />
      </button>

      <div
        className={`sidebar-overlay ${menuOpen ? 'visible' : ''}`}
        onClick={closeMenu}
        onKeyDown={(e) => e.key === 'Enter' && closeMenu()}
        role="presentation"
        aria-hidden={!menuOpen}
        tabIndex={-1}
      />

      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        leadCount={
          state.leads.filter(
            (l) => (l.review_status || 'approved') === 'approved'
          ).length
        }
        isOpen={menuOpen}
        onNavigate={closeMenu}
        aiReady={aiReady}
        aiProvider={aiProvider}
      />

      <main className="main" id="main-content">
        {showMobileSetupHint && (
          <div className="mobile-setup-banner" role="status">
            <Icon name="sparkles" size={16} />
            <span>Finish setup on desktop for the full onboarding experience.</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setActiveTab('settings')}
            >
              Settings
            </button>
          </div>
        )}
        {Object.entries(PANELS).map(([id, Panel]) => (
          <div
            key={id}
            className={`panel ${activeTab === id ? 'active' : ''}`}
          >
            {activeTab === id && <Panel />}
          </div>
        ))}
      </main>

      <AiResponseModal
        open={aiModal.open}
        label={aiModal.label}
        content={aiModal.content}
        loading={aiModal.loading}
        error={aiModal.error}
        onClose={closeAiModal}
      />
    </div>
  );
}

function AppGate() {
  const queryClient = useQueryClient();
  const { isAuthenticated, loading, activeWorkspaceId } = useAuth();

  useEffect(() => {
    if (!activeWorkspaceId) return;
    queryClient.removeQueries({ queryKey: queryKeys.workspace });
    queryClient.removeQueries({ queryKey: queryKeys.dashboard });
    queryClient.removeQueries({ queryKey: queryKeys.settingsBundle });
    queryClient.removeQueries({ queryKey: queryKeys.scraperStatus });
    queryClient.removeQueries({ queryKey: queryKeys.googleModels });
  }, [activeWorkspaceId, queryClient]);

  if (loading || !isAuthenticated) {
    return <AuthScreen />;
  }

  return (
    <AppProvider key={activeWorkspaceId ?? 'default'}>
      <AppShell />
    </AppProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </ThemeProvider>
  );
}
