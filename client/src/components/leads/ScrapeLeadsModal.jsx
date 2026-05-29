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
} from '../../data/scrapeSources';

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
}) {
  const [step, setStep] = useState('keywords');
  const [selected, setSelected] = useState(new Set());
  const [selectedPlatforms, setSelectedPlatforms] = useState(new Set());
  const [customKeyword, setCustomKeyword] = useState('');
  const [reviewSelected, setReviewSelected] = useState(new Set());
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep('keywords');
    setSelected(new Set());
    setCustomKeyword('');
    setReviewSelected(new Set());
    setSelectedPlatforms(new Set());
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
    if (!scraperRunning && scrapeStatus?.finished_at && step === 'running') {
      setStep('review');
      setReviewSelected(new Set((pendingLeads || []).map((l) => l.id)));
    }
  }, [scraperRunning, scrapeStatus, step, pendingLeads]);

  const keywordList = useMemo(() => keywordOptions || [], [keywordOptions]);

  const platformSources = useMemo(
    () => keysToSources(Array.from(selectedPlatforms)),
    [selectedPlatforms]
  );

  const needsFirecrawlKey =
    hasFirecrawlSourceSelected(platformSources) && !hasFirecrawlKey;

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
    const platforms = Array.from(selectedPlatforms);
    if (!keywords.length || !platforms.length || needsFirecrawlKey) return;
    setStep('running');
    try {
      await onStartScrape({ keywords, platforms });
    } catch {
      setStep('keywords');
    }
  };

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

  const canStart =
    selected.size > 0 && selectedPlatforms.size > 0 && !needsFirecrawlKey && !keywordsLoading;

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
              {step === 'keywords' && 'Find US remote job leads'}
              {step === 'running' && 'Scraping…'}
              {step === 'review' && 'Review & approve leads'}
            </h2>
            <p className="modal-sub scrape-modal-sub">
              {step === 'keywords' &&
                'Pick platforms (LinkedIn, Upwork, Indeed, job boards, and more), then keywords. New leads stay pending until you approve them.'}
              {step === 'running' &&
                (scrapeStatus?.message ||
                  'Searching listings and opening job pages for descriptions, pay, tech stack, and contact details. This may take a few minutes.')}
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
            <div className="scrape-modal-config">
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

              <section className="scrape-config-col scrape-config-keywords">
                <div className="scrape-section-head">
                  <div className="scrape-section-title-row">
                    <h3 className="scrape-section-label">Keywords</h3>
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
                        Custom keyword
                      </label>
                      <div className="scrape-custom-keyword-row">
                        <input
                          id="scrape-custom-kw"
                          className="input"
                          placeholder="Add custom keyword…"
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
                selectedPlatforms.size === 0 &&
                selected.size === 0 && (
                  <p className="scrape-modal-empty-hint" role="status">
                    Nothing selected yet — choose platforms and keywords, or tap{' '}
                    <strong>US remote preset</strong>.
                  </p>
                )}

              {needsFirecrawlKey && (
                <p className="scrape-modal-banner scrape-modal-firecrawl-warn" role="alert">
                  <Icon name="alert-circle" size={16} />
                  Deselect Firecrawl platforms or add your API key in Settings to start scraping.
                </p>
              )}
            </div>
          )}

          {step === 'running' && (
            <div className="scrape-modal-running">
              <Spinner size="lg" label="Scraping job boards" />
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
              {!pendingLeads?.length ? (
                <p className="scrape-modal-empty">
                  No new pending leads from this run. They may already exist in your pipeline or
                  were filtered out.
                </p>
              ) : (
                <div className="scrape-review-list">
                  {pendingLeads.map((lead) => (
                    <label key={lead.id} className="scrape-review-row">
                      <input
                        type="checkbox"
                        checked={reviewSelected.has(lead.id)}
                        onChange={() => toggleReview(lead.id)}
                      />
                      <div className="scrape-review-item">
                        <div className="scrape-review-top">
                          <strong>{lead.title || lead.name}</strong>
                          {lead.platform && (
                            <span className="lead-card-platform">{lead.platform}</span>
                          )}
                        </div>
                        <p className="scrape-review-meta">
                          {[lead.company, lead.country].filter(Boolean).join(' · ')}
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
                        {(lead.contact_email || lead.tech_stack) && (
                          <p className="scrape-review-contact">
                            {lead.contact_email && (
                              <a
                                href={`mailto:${lead.contact_email}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {lead.contact_email}
                              </a>
                            )}
                            {lead.tech_stack && (
                              <span className="scrape-review-tech">
                                {toPlainTextPreview(lead.tech_stack, 72)}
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
                  ))}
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
                    : !selectedPlatforms.size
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
                {pendingLeads?.length ? 'Review later' : 'Close'}
              </button>
              {pendingLeads?.length > 0 && (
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
