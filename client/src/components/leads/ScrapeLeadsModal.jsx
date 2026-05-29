import { useEffect, useMemo, useState } from 'react';
import Icon from '../ui/Icon';
import Spinner from '../ui/Spinner';
import CustomCheckbox from '../ui/CustomCheckbox';
import { formatValue } from '../../utils/helpers';
import { toPlainTextPreview } from '../../utils/plainText';
import {
  ALL_SCRAPE_SOURCES,
  API_SCRAPE_SOURCES,
  FIRECRAWL_SCRAPE_SOURCES,
  hasFirecrawlSourceSelected,
  keysToSources,
  GOOGLE_MAPS_SOURCE_KEY,
} from '../../data/scrapeSources';
import {
  formatWebsiteHost,
  getLeadMapsUrl,
  getLeadWebsiteUrl,
  isGoogleMapsLead,
} from '../../utils/mapsLead';
import { getJobSkillsDisplay, getLeadEmployer, getLeadHeadline } from '../../utils/jobLead';

const SCRAPE_MODES = [
  { id: 'jobs', label: 'Remote jobs', icon: 'search' },
  { id: 'maps', label: 'Google Maps businesses', icon: 'globe' },
];

export default function ScrapeLeadsModal({
  open,
  onClose,
  keywordOptions,
  keywordsLoading,
  scraperRunning,
  scrapeStatus,
  pendingLeads,
  hasFirecrawlKey,
  onStartScrape,
  onApprove,
  onReject,
  onApproveAll,
  onScrapePosting,
  scrapePostingLeadId,
}) {
  const [step, setStep] = useState('keywords');
  const [selected, setSelected] = useState(new Set());
  const [selectedPlatforms, setSelectedPlatforms] = useState(new Set());
  const [customKeyword, setCustomKeyword] = useState('');
  const [reviewSelected, setReviewSelected] = useState(new Set());
  const [approving, setApproving] = useState(false);
  const [runStartedAt, setRunStartedAt] = useState(null);
  const [scrapeMode, setScrapeMode] = useState('jobs');
  const [location, setLocation] = useState('');

  const isMapsMode = scrapeMode === 'maps';

  useEffect(() => {
    if (!open) return;
    setStep('keywords');
    setSelected(new Set());
    setCustomKeyword('');
    setReviewSelected(new Set());
    setSelectedPlatforms(new Set());
    setRunStartedAt(null);
    setScrapeMode('jobs');
    setLocation('');
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !scraperRunning && !approving) onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, scraperRunning, approving]);

  useEffect(() => {
    if (step !== 'running' || !runStartedAt || scraperRunning) return;
    if (!scrapeStatus?.finished_at) return;
    if (scrapeStatus.started_at && scrapeStatus.started_at !== runStartedAt) return;

    setStep('review');
    const leadsForReview =
      scrapeStatus.last_run_pending_leads?.length > 0
        ? scrapeStatus.last_run_pending_leads
        : pendingLeads || [];
    setReviewSelected(new Set(leadsForReview.map((l) => l.id)));
  }, [scraperRunning, scrapeStatus, step, pendingLeads, runStartedAt]);

  const keywordList = useMemo(() => keywordOptions || [], [keywordOptions]);

  const platformSources = useMemo(
    () => keysToSources(Array.from(selectedPlatforms)),
    [selectedPlatforms]
  );

  const mapsSelected = selectedPlatforms.has(GOOGLE_MAPS_SOURCE_KEY);

  const needsFirecrawlKey = isMapsMode
    ? !hasFirecrawlKey
    : hasFirecrawlSourceSelected(platformSources) && !hasFirecrawlKey;

  const needsLocation = isMapsMode || mapsSelected;

  const toggleKeyword = (kw) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(kw)) next.delete(kw);
      else next.add(kw);
      return next;
    });
  };

  const togglePlatform = (key, { requiresFirecrawl = false } = {}) => {
    if (requiresFirecrawl && !hasFirecrawlKey) return;
    setSelectedPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const firecrawlSelectedCount = FIRECRAWL_SCRAPE_SOURCES.filter((s) =>
    selectedPlatforms.has(s.key)
  ).length;
  const apiSelectedCount = API_SCRAPE_SOURCES.filter((s) =>
    selectedPlatforms.has(s.key)
  ).length;

  const addCustomKeyword = () => {
    const kw = customKeyword.trim();
    if (!kw) return;
    setSelected((prev) => new Set([...prev, kw]));
    setCustomKeyword('');
  };

  const toggleReview = (id) => {
    setReviewSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleStart = async () => {
    const keywords = Array.from(selected);
    const loc = location.trim();
    if (!keywords.length || needsFirecrawlKey) return;

    let platforms = Array.from(selectedPlatforms);
    let mode = 'jobs';

    if (isMapsMode) {
      if (!loc) return;
      platforms = [GOOGLE_MAPS_SOURCE_KEY];
      mode = 'maps';
    } else {
      if (!platforms.length) return;
      if (mapsSelected && !loc) return;
    }

    setStep('running');
    setRunStartedAt(null);
    try {
      const status = await onStartScrape({
        keywords,
        platforms,
        location: needsLocation ? loc : undefined,
        scrapeMode: mode,
      });
      if (status?.started_at) setRunStartedAt(status.started_at);
    } catch {
      setRunStartedAt(null);
      setStep('keywords');
    }
  };

  const reviewLeads = useMemo(() => {
    if (scrapeStatus?.last_run_pending_leads?.length) {
      return scrapeStatus.last_run_pending_leads;
    }
    return pendingLeads || [];
  }, [scrapeStatus?.last_run_pending_leads, pendingLeads]);

  const runSummary = useMemo(() => {
    if (!scrapeStatus?.finished_at) return null;
    const raw = scrapeStatus.listings_raw ?? scrapeStatus.listings_seen ?? 0;
    const matched = scrapeStatus.listings_matched ?? scrapeStatus.listings_seen ?? 0;
    const saved = scrapeStatus.new_leads ?? 0;
    const dupes = scrapeStatus.skipped_duplicates ?? 0;
    const errors = scrapeStatus.last_run_errors || [];
    return { raw, matched, saved, dupes, errors, message: scrapeStatus.message };
  }, [scrapeStatus]);

  const handleApproveSelected = async () => {
    const ids = Array.from(reviewSelected);
    if (!ids.length) return;
    setApproving(true);
    try {
      await onApprove(ids);
      onClose();
    } finally {
      setApproving(false);
    }
  };

  const handleApproveAll = async () => {
    setApproving(true);
    try {
      await onApproveAll();
      onClose();
    } finally {
      setApproving(false);
    }
  };

  const handleRejectSelected = async () => {
    const ids = Array.from(reviewSelected);
    if (!ids.length) return;
    setApproving(true);
    try {
      await onReject(ids);
      if ((pendingLeads?.length || 0) <= ids.length) {
        onClose();
      } else {
        setReviewSelected(new Set());
      }
    } finally {
      setApproving(false);
    }
  };

  const selectAllPlatforms = () => {
    setSelectedPlatforms(new Set(ALL_SCRAPE_SOURCES.map((s) => s.key)));
  };

  const selectUsRemoteDefaults = () => {
    setSelectedPlatforms(
      new Set([
        'remoteok',
        'remotive',
        'jobicy',
        'linkedin_jobs',
        'upwork',
        'indeed',
        'weworkremotely',
        'google_jobs',
      ])
    );
  };

  if (!open) return null;

  const canStart = isMapsMode
    ? selected.size > 0 &&
      location.trim().length > 0 &&
      hasFirecrawlKey &&
      !keywordsLoading
    : selected.size > 0 &&
      selectedPlatforms.size > 0 &&
      !needsFirecrawlKey &&
      !(mapsSelected && !location.trim()) &&
      !keywordsLoading;

  return (
    <div
      className="modal-overlay modal-overlay-top scrape-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scrape-modal-title"
      onClick={scraperRunning || approving ? undefined : onClose}
    >
      <div className="modal-card scrape-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header scrape-modal-header">
          <div className="scrape-modal-header-copy">
            <h2 id="scrape-modal-title" className="modal-title">
              {step === 'keywords' &&
                (isMapsMode ? 'Find local businesses (Google Maps)' : 'Find US remote job leads')}
              {step === 'running' && (isMapsMode ? 'Scraping Google Maps…' : 'Scraping…')}
              {step === 'review' && 'Review & approve leads'}
            </h2>
            <p className="modal-sub scrape-modal-sub">
              {step === 'keywords' &&
                (isMapsMode
                  ? 'Enter a location and business keywords. Firecrawl pulls Google Maps listings with phone, website, and address when available.'
                  : 'Pick platforms (LinkedIn, Upwork, Indeed, job boards, and more), then keywords. New leads stay pending until you approve them.')}
              {step === 'running' &&
                (scrapeStatus?.message ||
                  (isMapsMode
                    ? 'Searching Google Maps and opening business pages for contact details and websites. This may take a few minutes.'
                    : 'Expanding search pages into individual jobs, then opening each posting for pay, budget, tech stack, and contact details. This may take several minutes.'))}
              {step === 'review' &&
                'Approve leads to add them to your pipeline, or reject to move them to deleted (removed after 24 hours).'}
            </p>
          </div>
          <button
            type="button"
            className="scrape-modal-close"
            onClick={onClose}
            disabled={scraperRunning || approving}
            aria-label="Close"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="modal-body scrape-modal-body">
          {step === 'keywords' && (
            <>
              <div className="scrape-mode-tabs" role="tablist" aria-label="Scrape type">
                {SCRAPE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={scrapeMode === m.id}
                    className={`scrape-mode-tab${scrapeMode === m.id ? ' is-active' : ''}`}
                    onClick={() => setScrapeMode(m.id)}
                  >
                    <Icon name={m.icon} size={15} />
                    {m.label}
                  </button>
                ))}
              </div>

              {(isMapsMode || mapsSelected) && (
                <div className="scrape-location-field">
                  <label className="scrape-location-label" htmlFor="scrape-location">
                    Location <span className="scrape-required">*</span>
                  </label>
                  <input
                    id="scrape-location"
                    className="input"
                    placeholder="e.g. Austin TX, Miami FL, Manhattan NY"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                  <p className="scrape-location-hint">
                    City, metro, or region used in Google Maps search.
                  </p>
                </div>
              )}

            <div className={`scrape-modal-config${isMapsMode ? ' scrape-modal-config-maps' : ''}`}>
              {!isMapsMode && (
              <section className="scrape-config-col scrape-config-platforms">
                <div className="scrape-section-head">
                  <div className="scrape-section-title-row">
                    <h3 className="scrape-section-label">Platforms</h3>
                    <span
                      className={`scrape-section-count${
                        selectedPlatforms.size === 0 ? ' is-empty' : ''
                      }`}
                    >
                      {selectedPlatforms.size === 0
                        ? 'None selected'
                        : `${selectedPlatforms.size} selected`}
                    </span>
                  </div>
                  <div className="scrape-section-toolbar">
                    <button type="button" className="btn btn-sm" onClick={selectUsRemoteDefaults}>
                      US remote preset
                    </button>
                    <button type="button" className="btn btn-sm" onClick={selectAllPlatforms}>
                      All
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setSelectedPlatforms(new Set())}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="scrape-source-group">
                  <div className="scrape-group-head">
                    <span className="scrape-group-label">Job board APIs</span>
                    <span className="scrape-group-meta">No Firecrawl key</span>
                    {apiSelectedCount > 0 && (
                      <span className="scrape-group-count">{apiSelectedCount}</span>
                    )}
                  </div>
                  <div className="scrape-chip-scroll">
                    <div className="scrape-chip-grid">
                      {API_SCRAPE_SOURCES.map((src) => {
                        const checked = selectedPlatforms.has(src.key);
                        return (
                          <CustomCheckbox
                            key={src.key}
                            className={`scrape-chip${checked ? ' is-on' : ''}`}
                            checked={checked}
                            onChange={() => togglePlatform(src.key)}
                            title={src.description}
                          >
                            {src.label}
                          </CustomCheckbox>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div
                  className={`scrape-source-group scrape-source-firecrawl${
                    !hasFirecrawlKey ? ' is-locked' : ''
                  }`}
                >
                  <div className="scrape-group-head">
                    <span className="scrape-group-label">Firecrawl · US remote</span>
                    {hasFirecrawlKey ? (
                      <span className="scrape-status-pill scrape-status-ok">Key saved</span>
                    ) : (
                      <span className="scrape-status-pill scrape-status-warn">Key required</span>
                    )}
                    {firecrawlSelectedCount > 0 && (
                      <span className="scrape-group-count">{firecrawlSelectedCount}</span>
                    )}
                  </div>
                  {!hasFirecrawlKey && (
                    <p className="scrape-group-hint" role="status">
                      Add your Firecrawl API key in Settings → Scraper, then save. LinkedIn,
                      Upwork, and similar platforms need it.
                    </p>
                  )}
                  <div className="scrape-chip-scroll">
                    <div className="scrape-chip-grid">
                      {FIRECRAWL_SCRAPE_SOURCES.map((src) => {
                        const checked = selectedPlatforms.has(src.key);
                        const locked = !hasFirecrawlKey;
                        return (
                          <CustomCheckbox
                            key={src.key}
                            className={`scrape-chip scrape-chip-firecrawl${
                              checked ? ' is-on' : ''
                            }${locked ? ' is-disabled' : ''}`}
                            checked={checked}
                            disabled={locked}
                            onChange={() =>
                              togglePlatform(src.key, { requiresFirecrawl: true })
                            }
                            title={
                              locked
                                ? `${src.description} — add Firecrawl key in Settings`
                                : src.description
                            }
                          >
                            {src.label}
                          </CustomCheckbox>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
              )}

              {isMapsMode && (
                <div
                  className={`scrape-source-group scrape-source-firecrawl scrape-maps-only${
                    !hasFirecrawlKey ? ' is-locked' : ''
                  }`}
                >
                  <div className="scrape-group-head">
                    <span className="scrape-group-label">Firecrawl · Google Maps</span>
                    {hasFirecrawlKey ? (
                      <span className="scrape-status-pill scrape-status-ok">Key saved</span>
                    ) : (
                      <span className="scrape-status-pill scrape-status-warn">Key required</span>
                    )}
                  </div>
                  {!hasFirecrawlKey && (
                    <p className="scrape-group-hint" role="status">
                      Add your Firecrawl API key in Settings → Scraper. Google Maps business
                      scraping requires it.
                    </p>
                  )}
                </div>
              )}

              <section className="scrape-config-col scrape-config-keywords">
                <div className="scrape-section-head">
                  <div className="scrape-section-title-row">
                    <h3 className="scrape-section-label">
                      {isMapsMode ? 'Business keywords' : 'Keywords'}
                    </h3>
                    <span
                      className={`scrape-section-count${
                        selected.size === 0 ? ' is-empty' : ''
                      }`}
                    >
                      {selected.size === 0
                        ? 'None selected'
                        : `${selected.size} selected`}
                    </span>
                  </div>
                  <div className="scrape-section-toolbar">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setSelected(new Set(keywordList))}
                      disabled={keywordsLoading}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setSelected(new Set())}
                      disabled={keywordsLoading}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {keywordsLoading ? (
                  <div className="scrape-modal-loading scrape-modal-loading-compact">
                    <Spinner size="md" label="Loading keywords…" />
                  </div>
                ) : (
                  <>
                    <div className="scrape-chip-scroll scrape-chip-scroll-keywords">
                      <div className="scrape-chip-grid">
                        {keywordList.map((kw) => {
                          const checked = selected.has(kw);
                          return (
                            <CustomCheckbox
                              key={kw}
                              className={`scrape-chip${checked ? ' is-on' : ''}`}
                              checked={checked}
                              onChange={() => toggleKeyword(kw)}
                            >
                              {kw}
                            </CustomCheckbox>
                          );
                        })}
                      </div>
                    </div>
                    <div className="scrape-custom-keyword">
                      <label className="scrape-custom-keyword-label" htmlFor="scrape-custom-kw">
                        {isMapsMode ? 'Custom business type' : 'Custom keyword'}
                      </label>
                      <div className="scrape-custom-keyword-row">
                        <input
                          id="scrape-custom-kw"
                          className="input"
                          placeholder={
                            isMapsMode
                              ? 'e.g. HVAC contractor, law firm…'
                              : 'Add custom keyword…'
                          }
                          value={customKeyword}
                          onChange={(e) => setCustomKeyword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addCustomKeyword();
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={addCustomKeyword}
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>

              {!keywordsLoading &&
                selected.size === 0 &&
                (isMapsMode ? !location.trim() : selectedPlatforms.size === 0) && (
                  <p className="scrape-modal-empty-hint" role="status">
                    {isMapsMode
                      ? 'Add a location and at least one business keyword (e.g. plumber, dental clinic).'
                      : (
                        <>
                          Nothing selected yet — choose platforms and keywords, or tap{' '}
                          <strong>US remote preset</strong>.
                        </>
                        )}
                  </p>
                )}

              {needsFirecrawlKey && (
                <p className="scrape-modal-banner scrape-modal-firecrawl-warn" role="alert">
                  <Icon name="alert-circle" size={16} />
                  {isMapsMode
                    ? 'Add your Firecrawl API key in Settings to scrape Google Maps businesses.'
                    : 'Deselect Firecrawl platforms or add your API key in Settings to start scraping.'}
                </p>
              )}
            </div>
            </>
          )}

          {step === 'running' && (
            <div className="scrape-modal-running">
              <Spinner
                size="lg"
                label={isMapsMode ? 'Scraping Google Maps' : 'Scraping job boards'}
              />
              {scrapeStatus?.last_error && (
                <p className="scrape-modal-error">{scrapeStatus.last_error}</p>
              )}
            </div>
          )}

          {step === 'review' && (
            <>
              {scrapeStatus?.last_error && (
                <p className="scrape-modal-error">{scrapeStatus.last_error}</p>
              )}
              {!reviewLeads?.length ? (
                <div className="scrape-modal-empty">
                  <p>
                    {runSummary?.saved === 0
                      ? 'No new leads were saved from this run.'
                      : 'No leads to show for this run.'}
                  </p>
                  {runSummary && (
                    <ul className="scrape-run-summary">
                      <li>
                        <strong>{runSummary.raw}</strong> listing
                        {runSummary.raw === 1 ? '' : 's'} fetched
                      </li>
                      <li>
                        <strong>{runSummary.matched}</strong> matched your keywords
                      </li>
                      <li>
                        <strong>{runSummary.saved}</strong> new lead
                        {runSummary.saved === 1 ? '' : 's'} saved
                      </li>
                      {runSummary.dupes > 0 && (
                        <li>
                          <strong>{runSummary.dupes}</strong> skipped as duplicates (already in
                          your pipeline)
                        </li>
                      )}
                    </ul>
                  )}
                  {runSummary?.raw === 0 && (
                    <p className="scrape-modal-empty-tip">
                      Try different platforms or keywords, and confirm your Firecrawl key is saved
                      in Settings if using LinkedIn, Upwork, or Indeed.
                    </p>
                  )}
                  {runSummary?.raw > 0 && runSummary.matched === 0 && (
                    <p className="scrape-modal-empty-tip">
                      Listings were found but none matched your keywords. Try broader terms or use
                      the <strong>All</strong> button for keywords.
                    </p>
                  )}
                  {runSummary?.matched > 0 && runSummary.saved === 0 && (
                    <p className="scrape-modal-empty-tip">
                      Matches were found but all were already in your pipeline. Check the Pending
                      tab for existing scraped leads.
                    </p>
                  )}
                  {runSummary?.errors?.length > 0 && (
                    <div className="scrape-modal-errors">
                      <p>Platform notes:</p>
                      <ul>
                        {runSummary.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {runSummary?.message && (
                    <p className="scrape-modal-empty-meta">{runSummary.message}</p>
                  )}
                </div>
              ) : (
                <div className="scrape-review-list">
                  {reviewLeads.map((lead) => {
                    const postingBusy = scrapePostingLeadId === lead.id;
                    const canEnrich =
                      hasFirecrawlKey &&
                      lead.url &&
                      !isGoogleMapsLead(lead) &&
                      onScrapePosting;
                    return (
                    <div key={lead.id} className="scrape-review-row">
                      <label className="scrape-review-check">
                      <input
                        type="checkbox"
                        checked={reviewSelected.has(lead.id)}
                        onChange={() => toggleReview(lead.id)}
                        disabled={Boolean(scrapePostingLeadId)}
                      />
                      <div className="scrape-review-item">
                        <div className="scrape-review-top">
                          <strong>{getLeadHeadline(lead)}</strong>
                          {lead.platform && (
                            <span className="lead-card-platform">{lead.platform}</span>
                          )}
                        </div>
                        <p className="scrape-review-meta">
                          {[
                            getLeadEmployer(lead) || lead.company,
                            lead.country,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          {lead.pay_range && <span> · {lead.pay_range}</span>}
                          {lead.job_duration && <span> · {lead.job_duration}</span>}
                          {lead.ai_score > 0 && (
                            <span className="lead-score-pill score-mid">
                              {' '}
                              AI {lead.ai_score}
                            </span>
                          )}
                          {lead.budget_value > 0 && (
                            <span> · {formatValue(lead.budget_value)}</span>
                          )}
                        </p>
                        {(lead.contact_email ||
                          lead.contact_phone ||
                          getLeadWebsiteUrl(lead) ||
                          getLeadMapsUrl(lead) ||
                          lead.tech_stack) && (
                          <p className="scrape-review-contact">
                            {lead.contact_phone && <span>{lead.contact_phone}</span>}
                            {getLeadWebsiteUrl(lead) && (
                              <a
                                href={getLeadWebsiteUrl(lead)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {formatWebsiteHost(getLeadWebsiteUrl(lead))}
                              </a>
                            )}
                            {isGoogleMapsLead(lead) && !getLeadWebsiteUrl(lead) && (
                              <span className="scrape-review-no-web">No website</span>
                            )}
                            {lead.contact_email && (
                              <a
                                href={`mailto:${lead.contact_email}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {lead.contact_email}
                              </a>
                            )}
                            {getLeadMapsUrl(lead) && (
                              <a
                                href={getLeadMapsUrl(lead)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                              >
                                Maps
                              </a>
                            )}
                            {!isGoogleMapsLead(lead) && getJobSkillsDisplay(lead) && (
                              <span className="scrape-review-tech">
                                {toPlainTextPreview(getJobSkillsDisplay(lead).value, 72)}
                              </span>
                            )}
                          </p>
                        )}
                        {(lead.description || lead.notes) && (
                          <p className="scrape-review-snippet">
                            {toPlainTextPreview(lead.description || lead.notes, 160)}
                          </p>
                        )}
                        {lead.url && (
                          <a
                            href={lead.url}
                            target="_blank"
                            rel="noreferrer"
                            className="scrape-review-link"
                            onClick={(e) => e.stopPropagation()}
                          >
                            View listing
                          </a>
                        )}
                      </div>
                      </label>
                      {canEnrich && (
                        <button
                          type="button"
                          className="btn btn-sm scrape-review-scrape-btn"
                          disabled={Boolean(scrapePostingLeadId)}
                          onClick={() => onScrapePosting(lead)}
                        >
                          {postingBusy ? (
                            <Spinner size="sm" />
                          ) : (
                            <>
                              <Icon name="globe" size={14} />
                              Scrape posting
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <footer className="modal-footer scrape-modal-footer">
          {step === 'keywords' && (
            <div className="scrape-modal-footer-actions">
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-accent btn-with-icon"
                disabled={!canStart}
                onClick={handleStart}
                title={
                  needsFirecrawlKey
                    ? 'Add Firecrawl API key in Settings'
                    : isMapsMode && !location.trim()
                      ? 'Enter a location'
                      : !isMapsMode && !selectedPlatforms.size
                        ? 'Select at least one platform'
                        : !selected.size
                          ? 'Select at least one keyword'
                          : undefined
                }
              >
                <Icon name="globe" size={16} />
                Start scrape
              </button>
            </div>
          )}
          {step === 'running' && (
            <button type="button" className="btn" disabled>
              Please wait…
            </button>
          )}
          {step === 'review' && (
            <>
              <button type="button" className="btn" onClick={onClose} disabled={approving}>
                {reviewLeads?.length ? 'Review later' : 'Close'}
              </button>
              {reviewLeads?.length > 0 && (
                <>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={!reviewSelected.size || approving}
                    onClick={handleRejectSelected}
                  >
                    Reject selected
                  </button>
                  <button
                    type="button"
                    className="btn btn-ai"
                    disabled={!reviewSelected.size || approving}
                    onClick={handleApproveSelected}
                  >
                    Approve selected ({reviewSelected.size})
                  </button>
                  <button
                    type="button"
                    className="btn btn-accent"
                    disabled={approving}
                    onClick={handleApproveAll}
                  >
                    Approve all
                  </button>
                </>
              )}
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
