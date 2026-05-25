import { NAV_ITEMS } from '../data/constants';

export default function Sidebar({
  activeTab,
  onTabChange,
  leadCount,
  isOpen = false,
  onNavigate,
}) {
  const handleNav = (id) => {
    onTabChange(id);
    onNavigate?.();
  };

  return (
    <aside
      className={`sidebar ${isOpen ? 'open' : ''}`}
      id="app-sidebar"
      aria-label="Main navigation"
    >
      <div className="sidebar-logo">
        <div className="logo-mark">
          <div className="logo-icon" aria-hidden="true">
            ⚕
          </div>
          <div>
            <div className="logo-text">Growth OS</div>
            <div className="logo-sub">HealthTech</div>
          </div>
        </div>
      </div>
      <nav className="nav" aria-label="App sections">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => handleNav(item.id)}
            aria-current={activeTab === item.id ? 'page' : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="nav-label">{item.label}</span>
            {item.badge && (
              <span className="nav-badge" aria-label={`${leadCount} leads`}>
                {leadCount}
              </span>
            )}
          </button>
        ))}
      </nav>
      <div className="sidebar-footer">
        <div className="ai-status">
          <div className="ai-dot" aria-hidden="true" />
          Claude AI active
        </div>
        <div style={{ marginTop: 6, color: 'var(--text3)' }}>
          30-day sprint mode
        </div>
      </div>
    </aside>
  );
}
