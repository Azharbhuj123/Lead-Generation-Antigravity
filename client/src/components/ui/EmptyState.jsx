import Icon from './Icon';

export default function EmptyState({
  icon = '◎',
  iconName,
  title,
  description,
  children,
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon" aria-hidden="true">
        {iconName ? <Icon name={iconName} size={28} /> : icon}
      </div>
      <h3 className="empty-state-title">{title}</h3>
      {description && <p className="empty-state-desc">{description}</p>}
      {children && <div className="empty-state-actions">{children}</div>}
    </div>
  );
}
