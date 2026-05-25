import { useEffect } from 'react';
import AiResponseBox from './AiResponseBox';
import Icon from './ui/Icon';
import IconButton from './ui/IconButton';

export default function AiResponseModal({
  open,
  label,
  content,
  loading,
  error,
  onClose,
}) {
  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, loading, onClose]);

  if (!open) return null;

  const canCopy =
    Boolean(content) && !loading && !error && typeof content === 'string';

  const handleCopy = async () => {
    if (!canCopy) return;
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div
      className="modal-overlay modal-overlay-top ai-response-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-response-modal-title"
      aria-busy={loading}
      onClick={loading ? undefined : onClose}
    >
      <div
        className="modal-card ai-response-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="ai-response-modal-title" className="modal-title">
              {label || 'AI response'}
            </h2>
            <p className="modal-sub">
              {loading ? 'Generating…' : 'From your configured AI agent'}
            </p>
          </div>
          <IconButton
            icon="x"
            label="Close"
            onClick={onClose}
            disabled={loading}
          />
        </div>

        <div className="modal-body ai-response-modal-body">
          <AiResponseBox
            hideLabel
            label={label}
            content={content}
            loading={loading}
            active
            error={error}
          />
        </div>

        <div className="modal-footer">
          {canCopy && (
            <button type="button" className="btn btn-sm" onClick={handleCopy}>
              <Icon name="copy" size={14} />
              Copy to clipboard
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-accent"
            onClick={onClose}
            disabled={loading}
          >
            {loading ? 'Please wait…' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
