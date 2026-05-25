import Icon from './Icon';

/**
 * Sticky page header used on every main panel.
 */
export default function PageHeader({
  title,
  subtitle,
  icon,
  eyebrow = 'Growth OS',
  actions,
  className = '',
}) {
  return (
    <header className={`topbar page-header ${className}`.trim()}>
      <div className="page-header-main">
        {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {subtitle && (
          <p className="page-sub">
            {icon && (
              <span className="page-sub-icon-wrap" aria-hidden="true">
                <Icon name={icon} size={14} className="page-sub-icon" />
              </span>
            )}
            <span className="page-sub-text">{subtitle}</span>
          </p>
        )}
      </div>
      {actions ? <div className="topbar-actions">{actions}</div> : null}
    </header>
  );
}
