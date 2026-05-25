import { useEffect } from 'react';
import Icon from '../ui/Icon';
import LeadForm from './LeadForm';

export default function LeadFormModal({
  open,
  title,
  subtitle,
  form,
  onChange,
  onSubmit,
  onClose,
  submitLabel,
  saving = false,
}) {
  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, saving]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-form-modal-title"
      onClick={saving ? undefined : onClose}
    >
      <div
        className="modal-card modal-card-form"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="lead-form-modal-title" className="modal-title">
              {title}
            </h2>
            {subtitle && <p className="modal-sub">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="btn btn-sm btn-icon-only"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="modal-body modal-body-form">
          <div className="modal-form-scroll">
            <LeadForm
              embedded
              form={form}
              onChange={onChange}
              onSubmit={onSubmit}
              onCancel={onClose}
              submitLabel={submitLabel}
              saving={saving}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
