import Badge from '../Badge';
import { formatValue, getStageBadgeClass } from '../../utils/helpers';

function leadInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function scoreClass(score) {
  if (score >= 80) return 'score-high';
  if (score >= 60) return 'score-mid';
  if (score > 0) return 'score-low';
  return '';
}

export default function LeadCard({ lead, onView, onEdit, onAdvance, onDelete }) {
  const badgeVariant = getStageBadgeClass(lead.stage).replace('badge-', '');

  return (
    <article className="lead-card">
      <button
        type="button"
        className="lead-card-avatar"
        onClick={onView}
        aria-label={`View ${lead.name}`}
      >
        {leadInitials(lead.name)}
      </button>

      <button type="button" className="lead-card-body" onClick={onView}>
        <div className="lead-card-top">
          <h3 className="lead-card-name">{lead.name}</h3>
          {lead.platform && (
            <span className="lead-card-platform">{lead.platform}</span>
          )}
        </div>
        <p className="lead-card-meta-line">
          {[lead.role, lead.company].filter(Boolean).join(' · ') || 'No role set'}
        </p>
        {(lead.notes || lead.description) && (
          <p className="lead-card-snippet">
            {(lead.notes || lead.description || '').slice(0, 100)}
            {(lead.notes || lead.description || '').length > 100 ? '…' : ''}
          </p>
        )}
      </button>

      <div className="lead-card-aside">
        <Badge variant={badgeVariant}>{lead.stage}</Badge>
        {lead.ai_score > 0 && (
          <span className={`lead-score-pill ${scoreClass(lead.ai_score)}`}>
            AI {lead.ai_score}
          </span>
        )}
        <span className="lead-card-value">{formatValue(lead.value)}</span>
      </div>

      <div className="lead-card-actions">
        <button type="button" className="btn btn-sm" onClick={onView} title="View details">
          View
        </button>
        <button type="button" className="btn btn-sm" onClick={onEdit} title="Edit lead">
          Edit
        </button>
        <button
          type="button"
          className="btn btn-sm btn-icon"
          onClick={onAdvance}
          title="Advance to next stage"
        >
          →
        </button>
        <button
          type="button"
          className="btn btn-sm btn-danger"
          onClick={onDelete}
          title="Delete lead"
        >
          ✕
        </button>
      </div>
    </article>
  );
}
