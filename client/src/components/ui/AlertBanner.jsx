import { useEffect } from 'react';

const ICONS = {
  success: '✓',
  error: '!',
  info: 'i',
  warning: '⚠',
};

export default function AlertBanner({
  type = 'info',
  title,
  message,
  onDismiss,
  action,
  autoDismissMs = 0,
}) {
  useEffect(() => {
    if (!autoDismissMs || !onDismiss) return undefined;
    const t = setTimeout(onDismiss, autoDismissMs);
    return () => clearTimeout(t);
  }, [autoDismissMs, onDismiss, message]);

  if (!message && !title) return null;

  return (
    <div className={`alert-banner alert-${type}`} role="alert">
      <span className="alert-icon" aria-hidden="true">
        {ICONS[type] || ICONS.info}
      </span>
      <div className="alert-body">
        {title && <div className="alert-title">{title}</div>}
        {message && <div className="alert-message">{message}</div>}
        {action}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="alert-dismiss"
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          ✕
        </button>
      )}
    </div>
  );
}
