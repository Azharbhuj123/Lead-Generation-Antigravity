import Badge from '../Badge';
import Icon from '../ui/Icon';
import IconButton from '../ui/IconButton';
import { formatTimestamp, formatValue, getStageBadgeClass } from '../../utils/helpers';
import { toPlainText } from '../../utils/plainText';

function DetailRow({ label, children }) {
  if (children == null || children === '' || children === '—') return null;
  return (
    <div className="lead-detail-row">
      <span className="lead-detail-label">{label}</span>
      <span className="lead-detail-value">{children}</span>
    </div>
  );
}

function leadInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function LeadDetailModal({
  lead,
  onClose,
  onEdit,
  onDelete,
  onRestore,
  reviewStatus,
  deletedHint,
}) {
  if (!lead) return null;

  const isDeleted = reviewStatus === 'deleted';

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-detail-title"
      onClick={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="modal-card lead-detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header lead-detail-header">
          <div className="lead-detail-hero">
            <div className="lead-detail-avatar" aria-hidden="true">
              {leadInitials(lead.name)}
            </div>
            <div>
              <h2 id="lead-detail-title" className="modal-title">
                {lead.name}
              </h2>
              <p className="modal-sub">
                {lead.platform || 'Manual'} · Added {formatTimestamp(lead.added)}
              </p>
            </div>
          </div>
          <IconButton icon="x" label="Close" onClick={onClose} />
        </div>

        <div className="modal-body">
          <div className="lead-detail-badges">
            <Badge variant={getStageBadgeClass(lead.stage).replace('badge-', '')}>
              {lead.stage}
            </Badge>
            {lead.category && <Badge variant="amber">{lead.category}</Badge>}
            {lead.urgency === 'High' && <Badge variant="red">Urgent</Badge>}
            {lead.ai_score > 0 && (
              <span className="lead-score-pill score-high">AI {lead.ai_score}</span>
            )}
            <span className="lead-detail-value-lg">{formatValue(lead.value)}</span>
          </div>

          <div className="lead-detail-grid">
            <DetailRow label="Role / ICP">{lead.role}</DetailRow>
            <DetailRow label="Title">{lead.title}</DetailRow>
            <DetailRow label="Company">{lead.company}</DetailRow>
            <DetailRow label="Skills">{lead.skills || lead.tech_stack}</DetailRow>
            <DetailRow label="Tech stack">{lead.tech_stack}</DetailRow>
            <DetailRow label="Pay / budget">{lead.pay_range}</DetailRow>
            <DetailRow label="Duration">{lead.job_duration}</DetailRow>
            <DetailRow label="Contact">{lead.contact_name}</DetailRow>
            <DetailRow label="Email">
              {lead.contact_email ? (
                <a href={`mailto:${lead.contact_email}`} className="lead-detail-link">
                  {lead.contact_email}
                </a>
              ) : null}
            </DetailRow>
            <DetailRow label="Phone">{lead.contact_phone}</DetailRow>
            <DetailRow label="Notes">{toPlainText(lead.notes)}</DetailRow>
            <DetailRow label="Description">
              <span className="lead-detail-block">
                {toPlainText(lead.description) || '—'}
              </span>
            </DetailRow>
            {lead.url ? (
              <DetailRow label="Source">
                <a
                  href={lead.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lead-detail-link"
                >
                  Open listing
                  <Icon name="external-link" size={14} className="icon-inline" />
                </a>
              </DetailRow>
            ) : (
              <DetailRow label="Source">No URL on file</DetailRow>
            )}
          </div>
          {isDeleted && deletedHint && (
            <p className="lead-deleted-hint lead-detail-deleted-hint">{deletedHint}</p>
          )}
        </div>

        <div className="modal-footer">
          {isDeleted ? (
            <>
              {onRestore && (
                <button
                  type="button"
                  className="btn btn-accent btn-with-icon"
                  onClick={() => onRestore(lead)}
                >
                  <Icon name="refresh-cw" size={16} />
                  Restore to pipeline
                </button>
              )}
              <button type="button" className="btn" onClick={onClose}>
                Close
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-danger btn-with-icon"
                onClick={() => onDelete(lead)}
              >
                <Icon name="trash" size={16} />
                Delete
              </button>
              <button
                type="button"
                className="btn btn-accent btn-with-icon"
                onClick={() => onEdit(lead)}
              >
                <Icon name="pencil" size={16} />
                Edit lead
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
