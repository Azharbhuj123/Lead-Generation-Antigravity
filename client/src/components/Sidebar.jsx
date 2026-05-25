import { NAV_ITEMS } from '../data/constants';

export default function Sidebar({ activeTab, onTabChange, leadCount }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-mark">
          <div className="logo-icon">⚕</div>
          <div>
            <div className="logo-text">Growth OS</div>
            <div className="logo-sub">HealthTech</div>
          </div>
        </div>
      </div>
      <nav className="nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => onTabChange(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span className="nav-label">{item.label}</span>
            {item.badge && (
              <span className="nav-badge">{leadCount}</span>
            )}
          </button>
        ))}
      </nav>
      <div className="sidebar-footer">
        <div className="ai-status">
          <div className="ai-dot" />
          Claude AI active
        </div>
        <div style={{ marginTop: 6, color: 'var(--text3)' }}>
          30-day sprint mode
        </div>
      </div>
    </aside>
  );
}
