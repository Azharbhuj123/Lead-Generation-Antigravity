import Badge from '../Badge';
import Icon from '../ui/Icon';
import IconButton from '../ui/IconButton';
import CustomCheckbox from '../ui/CustomCheckbox';
import { formatValue, getStageBadgeClass } from '../../utils/helpers';
import { toPlainTextPreview } from '../../utils/plainText';
import {
  formatWebsiteHost,
  getLeadWebsiteUrl,
  isGoogleMapsLead,
} from '../../utils/mapsLead';
import {
  getJobSkillsDisplay,
  getLeadEmployer,
  getLeadHeadline,
  getLeadSubtitle,
  leadInitialsFromHeadline,
} from '../../utils/jobLead';

function scoreClass(score) {
  if (score >= 80) return 'score-high';
  if (score >= 60) return 'score-mid';
  if (score > 0) return 'score-low';
  return '';
}

function LeadCardActions({
  lead,
  isDeleted,
  isPending,
  onView,
  onEdit,
  onAdvance,
  onApprove,
  onRestore,
  onDelete,
}) {
  return (
    <div
      className="lead-card-actions"
      role="group"
      aria-label={`Actions for ${lead.name}`}
    >
      <IconButton icon="eye" label="View details" onClick={onView} />
      {!isPending && !isDeleted && (
        <>
          <IconButton icon="pencil" label="Edit lead" onClick={onEdit} />
          <IconButton
            icon="chevron-right"
            label="Advance to next stage"
            onClick={onAdvance}
          />
        </>
      )}
      {isPending && onApprove && (
        <button
          type="button"
          className="btn btn-sm btn-accent"
          onClick={(e) => {
            e.stopPropagation();
            onApprove();
          }}
        >
          Approve
        </button>
      )}
      {isDeleted && onRestore && (
        <button
          type="button"
          className="btn btn-sm btn-accent btn-with-icon"
          onClick={(e) => {
            e.stopPropagation();
            onRestore();
          }}
        >
          <Icon name="refresh-cw" size={14} />
          Restore
        </button>
      )}
      {!isDeleted && (
        <IconButton
          icon="trash"
          label="Delete lead"
          onClick={onDelete}
          variant="btn-danger"
        />
      )}
    </div>
  );
}

export default function LeadCard({
  lead,
  onView,
  onEdit,
  onAdvance,
  onDelete,
  onApprove,
  onRestore,
  deletedHint,
  reviewMode,
  selectable = false,
  selected = false,
  onSelectChange,
}) {
  const badgeVariant = getStageBadgeClass(lead.stage).replace('badge-', '');

  const isDeleted = reviewMode === 'deleted';
  const isPending = reviewMode === 'pending';
  const headline = getLeadHeadline(lead);
  const skillsLine = !isGoogleMapsLead(lead) ? getJobSkillsDisplay(lead) : null;

  const actions = (
    <LeadCardActions
      lead={lead}
      isDeleted={isDeleted}
      isPending={isPending}
      onView={onView}
      onEdit={onEdit}
      onAdvance={onAdvance}
      onApprove={onApprove}
      onRestore={onRestore}
      onDelete={onDelete}
    />
  );

  return (
    <article
      className={`lead-card ${isDeleted ? 'lead-card--deleted' : ''}${
        selected ? ' lead-card--selected' : ''
      }`}
    >
      {selectable && (
        <CustomCheckbox
          className="lead-card-select"
          checked={selected}
          onChange={(checked) => onSelectChange?.(checked)}
          aria-label={`Select ${lead.name}`}
          onClick={(e) => e.stopPropagation()}
        />
      )}
      <button
        type="button"
        className="lead-card-avatar"
        onClick={onView}
        aria-label={`View ${lead.name}`}
      >
        {leadInitialsFromHeadline(headline)}
      </button>

      <button type="button" className="lead-card-body" onClick={onView}>
        <div className="lead-card-top">
          <h3 className="lead-card-name">{headline}</h3>
          {lead.platform && (
            <span className="lead-card-platform">{lead.platform}</span>
          )}
        </div>
        <p className="lead-card-meta-line">
          {isGoogleMapsLead(lead)
            ? [lead.category, lead.country].filter(Boolean).join(' · ') ||
              getLeadEmployer(lead) ||
              'Local business'
            : getLeadSubtitle(lead) || 'No details'}
        </p>
        {(lead.contact_email ||
          lead.contact_phone ||
          lead.pay_range ||
          skillsLine ||
          getLeadWebsiteUrl(lead)) && (
          <p className="lead-card-contact-line">
            {lead.contact_phone && (
              <span className="lead-card-phone">{lead.contact_phone}</span>
            )}
            {getLeadWebsiteUrl(lead) && (
              <a
                href={getLeadWebsiteUrl(lead)}
                target="_blank"
                rel="noreferrer"
                className="lead-card-website"
                onClick={(e) => e.stopPropagation()}
              >
                {formatWebsiteHost(getLeadWebsiteUrl(lead))}
              </a>
            )}
            {lead.contact_email && (
              <a
                href={`mailto:${lead.contact_email}`}
                className="lead-card-email"
                onClick={(e) => e.stopPropagation()}
              >
                {lead.contact_email}
              </a>
            )}
            {lead.pay_range && (
              <span className="lead-card-pay">{lead.pay_range}</span>
            )}
            {skillsLine && (
              <span className="lead-card-tech">
                {toPlainTextPreview(skillsLine.value, 48)}
              </span>
            )}
          </p>
        )}
        {lead.description && (
          <p className="lead-card-snippet">
            {toPlainTextPreview(lead.description, 100)}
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
        {Number(lead.value) > 0 && (
          <span className="lead-card-value">{formatValue(lead.value)}</span>
        )}
      </div>

      {isDeleted ? (
        <div className="lead-card-footer">
          {deletedHint && (
            <p className="lead-deleted-hint">{deletedHint}</p>
          )}
          {actions}
        </div>
      ) : (
        actions
      )}
    </article>
  );
}
