import './App.css';
import Sidebar from './components/Sidebar';
import DashboardPanel from './components/panels/DashboardPanel';
import LeadsPanel from './components/panels/LeadsPanel';
import OutreachPanel from './components/panels/OutreachPanel';
import ContentPanel from './components/panels/ContentPanel';
import OffersPanel from './components/panels/OffersPanel';
import TrackerPanel from './components/panels/TrackerPanel';
import { AppProvider, useApp } from './context/AppContext';

const PANELS = {
  dashboard: DashboardPanel,
  leads: LeadsPanel,
  outreach: OutreachPanel,
  content: ContentPanel,
  offers: OffersPanel,
  tracker: TrackerPanel,
};

function AppShell() {
  const { activeTab, setActiveTab, state } = useApp();

  return (
    <div className="app">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        leadCount={state.leads.length}
      />
      <div className="main">
        {Object.entries(PANELS).map(([id, Panel]) => (
          <div
            key={id}
            className={`panel ${activeTab === id ? 'active' : ''}`}
          >
            {activeTab === id && <Panel />}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
