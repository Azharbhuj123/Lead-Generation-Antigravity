import { useEffect } from 'react';
import Badge from '../Badge';
import Icon from '../ui/Icon';
import { formatValue } from '../../utils/helpers';

export default function OfferViewModal({
  open,
  offer,
  onClose,
  onEdit,
  onDelete,
}) {
  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !offer) return null;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offer-view-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card offer-view-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            {offer.featured && (
              <span className="offers-flagship-badge offer-view-flagship">
                <Icon name="star" size={12} />
                Flagship
              </span>
            )}
            <h2 id="offer-view-modal-title" className="modal-title">
              {offer.name}
            </h2>
            <p className="modal-sub">
              {offer.type} · {formatValue(offer.price)}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-icon-only"
            onClick={onClose}
            aria-label="Close"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <dl className="offer-view-details">
          <div className="offer-view-row">
            <dt>
              <Icon name="users" size={14} />
              Ideal customer
            </dt>
            <dd>{offer.who || '—'}</dd>
          </div>
          <div className="offer-view-row">
            <dt>
              <Icon name="target" size={14} />
              Promise / outcome
            </dt>
            <dd>{offer.outcome || '—'}</dd>
          </div>
          <div className="offer-view-row offer-view-row-inline">
            <dt>
              <Icon name="dollar-sign" size={14} />
              Price
            </dt>
            <dd>
              <span className="offers-offer-price">{formatValue(offer.price)}</span>
              <Badge variant="gray">{offer.type}</Badge>
            </dd>
          </div>
        </dl>

        <div className="modal-footer offer-view-footer">
          <button type="button" className="btn btn-danger btn-sm" onClick={onDelete}>
            <Icon name="trash" size={14} />
            Delete
          </button>
          <div className="offer-view-footer-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
            <button type="button" className="btn btn-accent" onClick={onEdit}>
              <Icon name="pencil" size={14} />
              Edit offer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
