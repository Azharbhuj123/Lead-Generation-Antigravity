import Badge from '../Badge';
import Icon from '../ui/Icon';
import IconButton from '../ui/IconButton';
import Spinner from '../ui/Spinner';
import { formatTimestamp, formatValue, getStageBadgeClass } from '../../utils/helpers';
import { toPlainText } from '../../utils/plainText';
import {
  formatWebsiteHost,
  getLeadMapsUrl,
  getLeadWebsiteUrl,
  isGoogleMapsLead,
} from '../../utils/mapsLead';
import {
  getJobNotesDisplay,
  getJobSkillsDisplay,
  getLeadEmployer,
  getLeadHeadline,
  getLeadSubtitle,
  isRedundantRole,
  leadInitialsFromHeadline,
} from '../../utils/jobLead';

function DetailRow({ label, children }) {
  if (children == null || children === '' || children === '—') return null;
  return (
    <div className="lead-detail-row">
      <span className="lead-detail-label">{label}</span>
      <span className="lead-detail-value">{children}</span>
    </div>
  );
}

export default function LeadDetailModal({
  lead,
  onClose,
  onEdit,
  onDelete,
  onRestore,
  onScrapePosting,
  scrapePostingBusy = false,
  canScrapePosting = false,
  reviewStatus,
  deletedHint,
}) {
  if (!lead) return null;

  const isDeleted = reviewStatus === 'deleted';
  const isMaps = isGoogleMapsLead(lead);
  const websiteUrl = getLeadWebsiteUrl(lead);
  const mapsUrl = getLeadMapsUrl(lead);
  const headline = getLeadHeadline(lead);
  const employer = getLeadEmployer(lead);
  const skillsDisplay = !isMaps ? getJobSkillsDisplay(lead) : null;
  const notesDisplay = !isMaps ? getJobNotesDisplay(lead) : '';
  const description = toPlainText(lead.description || '');
  const showValue = Number(lead.value) > 0;
  const showCategory =
    lead.category && !['job', 'listing'].includes(String(lead.category).toLowerCase());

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
              {leadInitialsFromHeadline(headline)}
            </div>
            <div className="lead-detail-hero-text">
              <h2 id="lead-detail-title" className="modal-title lead-detail-headline">
                {headline}
              </h2>
              <p className="modal-sub">
                {getLeadSubtitle(lead)} · Added {formatTimestamp(lead.added)}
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
            {showCategory && <Badge variant="amber">{lead.category}</Badge>}
            {lead.urgency === 'High' && <Badge variant="red">Urgent</Badge>}
            {lead.ai_score > 0 && (
              <span className="lead-score-pill score-high">AI {lead.ai_score}</span>
            )}
            {showValue && (
              <span className="lead-detail-value-lg">{formatValue(lead.value)}</span>
            )}
          </div>

          <div className="lead-detail-grid">
            {!isMaps && employer && <DetailRow label="Company">{employer}</DetailRow>}
            {!isMaps && !isRedundantRole(lead.role) && (
              <DetailRow label="Source platform">{lead.platform}</DetailRow>
            )}
            {isMaps && <DetailRow label="Business">{lead.company || lead.name}</DetailRow>}
            {isMaps && (
              <DetailRow label="Search category">{lead.category}</DetailRow>
            )}
            {skillsDisplay && (
              <DetailRow label={skillsDisplay.label}>{skillsDisplay.value}</DetailRow>
            )}
            {!isMaps && lead.pay_range && (
              <DetailRow label="Pay / budget">{lead.pay_range}</DetailRow>
            )}
            {!isMaps && lead.job_duration && (
              <DetailRow label="Duration">{lead.job_duration}</DetailRow>
            )}
            {lead.contact_name &&
              lead.contact_name !== headline &&
              !isPlatformContact(lead) && (
                <DetailRow label="Contact">{lead.contact_name}</DetailRow>
              )}
            {lead.contact_email && (
              <DetailRow label="Email">
                <a href={`mailto:${lead.contact_email}`} className="lead-detail-link">
                  {lead.contact_email}
                </a>
              </DetailRow>
            )}
            {lead.contact_phone && (
              <DetailRow label="Phone">{lead.contact_phone}</DetailRow>
            )}
            {isMaps && (
              <DetailRow label="Website">
                {websiteUrl ? (
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lead-detail-link"
                  >
                    {formatWebsiteHost(websiteUrl)}
                    <Icon name="external-link" size={14} className="icon-inline" />
                  </a>
                ) : (
                  <span className="lead-detail-muted">Not listed on Google Maps</span>
                )}
              </DetailRow>
            )}
            {isMaps && mapsUrl && (
              <DetailRow label="Google Maps">
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lead-detail-link"
                >
                  View on Maps
                  <Icon name="external-link" size={14} className="icon-inline" />
                </a>
              </DetailRow>
            )}
            {notesDisplay && <DetailRow label="Notes">{notesDisplay}</DetailRow>}
            {description && (
              <DetailRow label={isMaps ? 'Address & hours' : 'Description'}>
                <span className="lead-detail-block">{description}</span>
              </DetailRow>
            )}
            {lead.url && (
              <DetailRow label={isMaps ? 'Primary link' : 'Job listing'}>
                <a
                  href={lead.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lead-detail-link"
                >
                  {isMaps ? 'Open link' : 'View posting'}
                  <Icon name="external-link" size={14} className="icon-inline" />
                </a>
              </DetailRow>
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
                disabled={scrapePostingBusy}
              >
                <Icon name="trash" size={16} />
                Delete
              </button>
              {canScrapePosting && onScrapePosting && (
                <button
                  type="button"
                  className="btn btn-with-icon"
                  disabled={scrapePostingBusy}
                  onClick={() => onScrapePosting(lead)}
                  title={
                    lead.url
                      ? 'Scrape this job page for pay, duration, contact, and full description'
                      : 'Add a job posting URL first'
                  }
                >
                  {scrapePostingBusy ? (
                    <Spinner size="sm" />
                  ) : (
                    <Icon name="globe" size={16} />
                  )}
                  Scrape posting
                </button>
              )}
              <button
                type="button"
                className="btn btn-accent btn-with-icon"
                onClick={() => onEdit(lead)}
                disabled={scrapePostingBusy}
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

function isPlatformContact(lead) {
  const name = String(lead.contact_name || '').trim().toLowerCase();
  const platform = String(lead.platform || '').trim().toLowerCase();
  return name === platform;
}
