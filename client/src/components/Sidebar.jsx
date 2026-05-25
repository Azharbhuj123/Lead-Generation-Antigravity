import Icon from './ui/Icon';
import ThemeToggle from './ui/ThemeToggle';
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
      <div className="sidebar-brand">
        <div className="logo-mark">
          <div className="logo-icon" aria-hidden="true">
            <Icon name="activity" size={18} />
          </div>
          <div className="logo-copy">
            <div className="logo-text">Growth OS</div>
            <div className="logo-sub">v2 · HealthTech workspace</div>
          </div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="App sections">
        <p className="sidebar-nav-heading">Menu</p>
        <ul className="nav-list">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => handleNav(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className="nav-icon-wrap" aria-hidden="true">
                    <Icon name={item.icon} size={18} />
                  </span>
                  <span className="nav-copy">
                    <span className="nav-label">{item.label}</span>
                    {item.hint && (
                      <span className="nav-hint">{item.hint}</span>
                    )}
                  </span>
                  {item.badge && leadCount > 0 && (
                    <span className="nav-badge" aria-label={`${leadCount} leads`}>
                      {leadCount > 99 ? '99+' : leadCount}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="sidebar-footer">
        <ThemeToggle className="sidebar-theme-toggle" />
        <div className="sidebar-status-card">
          <div className="ai-status">
            <span className="ai-dot" aria-hidden="true" />
            <span>Claude AI ready</span>
          </div>
          <p className="sidebar-status-sub">30-day sprint mode</p>
        </div>
      </div>
    </aside>
  );
}
