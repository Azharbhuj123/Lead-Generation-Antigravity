import Icon from '../ui/Icon';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div
      className="modal-overlay modal-overlay-top"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onClick={onCancel}
    >
      <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
        <h3 id="confirm-title" className="modal-title">
          {title}
        </h3>
        <p className="modal-sub" style={{ marginTop: 8 }}>
          {message}
        </p>
        <div className="modal-footer" style={{ marginTop: 16 }}>
          <button type="button" className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn-with-icon ${danger ? 'btn-danger' : 'btn-accent'}`}
            onClick={onConfirm}
          >
            {danger && <Icon name="trash" size={16} />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
