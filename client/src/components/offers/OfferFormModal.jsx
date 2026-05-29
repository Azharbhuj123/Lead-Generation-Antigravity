import { useEffect } from 'react';
import CustomSelect from '../ui/CustomSelect';
import CustomTextarea from '../ui/CustomTextarea';
import Icon from '../ui/Icon';
import Spinner from '../ui/Spinner';

const OFFER_TYPE_OPTIONS = [
  { value: 'One-time', label: 'One-time' },
  { value: 'Monthly retainer', label: 'Monthly retainer' },
  { value: 'Per seat', label: 'Per seat' },
  { value: 'Custom', label: 'Custom' },
];

export default function OfferFormModal({
  open,
  mode = 'create',
  form,
  onChange,
  onSubmit,
  onClose,
  saving = false,
  error = null,
}) {
  const isEdit = mode === 'edit';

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

  const set = (key, value) => onChange({ ...form, [key]: value });

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offer-form-modal-title"
      onClick={saving ? undefined : onClose}
    >
      <div
        className="modal-card modal-card-form offer-form-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <p className="offer-modal-eyebrow">
              {isEdit ? 'Edit package' : 'New package'}
            </p>
            <h2 id="offer-form-modal-title" className="modal-title">
              {isEdit ? 'Update offer' : 'Create offer'}
            </h2>
            <p className="modal-sub">
              Name your package, who it&apos;s for, the outcome, and how you bill.
            </p>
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

        <form
          className="offer-form-modal-body"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {error && <p className="offer-form-error">{error}</p>}

          <label className="offers-field">
            <span className="label">Offer name</span>
            <input
              className="input"
              placeholder="e.g. Clinic Growth Sprint"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              autoFocus
              required
            />
          </label>

          <div className="offers-form-row-2">
            <label className="offers-field">
              <span className="label">Price (USD)</span>
              <input
                className="input"
                type="number"
                min="0"
                step="1"
                placeholder="1500"
                value={form.price}
                onChange={(e) => set('price', e.target.value)}
              />
            </label>
            <CustomSelect
              label="Billing type"
              value={form.type}
              onChange={(v) => set('type', v)}
              options={OFFER_TYPE_OPTIONS}
            />
          </div>

          <CustomTextarea
            className="offers-field"
            label="Who it's for (ICP)"
            rows={2}
            placeholder="Private clinic owners with 5–20 staff…"
            value={form.who}
            onChange={(who) => set('who', who)}
          />

          <CustomTextarea
            className="offers-field"
            label="Key outcome / promise"
            rows={3}
            placeholder="Book 30 more patients per month using our digital intake system…"
            value={form.outcome}
            onChange={(outcome) => set('outcome', outcome)}
          />

          <label className="offers-field offers-check offer-form-flagship">
            <input
              type="checkbox"
              checked={Boolean(form.featured)}
              onChange={(e) => set('featured', e.target.checked)}
            />
            <span>
              <strong>Flagship offer</strong>
              <small>Highlight as your primary package in the stack</small>
            </span>
          </label>

          <div className="modal-footer offer-form-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-accent" disabled={saving}>
              {saving ? (
                <Spinner size="sm" />
              ) : (
                <Icon name={isEdit ? 'check' : 'plus'} size={16} />
              )}
              {saving
                ? 'Saving…'
                : isEdit
                  ? 'Save changes'
                  : 'Create offer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
