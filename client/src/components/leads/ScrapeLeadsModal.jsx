import { useEffect, useMemo, useState } from 'react';
import Icon from '../ui/Icon';
import Spinner from '../ui/Spinner';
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
  defaultPlatformKeys,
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
    const preset =
      defaultPlatformKeys?.length > 0
        ? defaultPlatformKeys
        : ALL_SCRAPE_SOURCES.filter((s) => s.key !== 'arbeitnow' && s.key !== 'flexjobs').map(
            (s) => s.key
          );
    setSelectedPlatforms(new Set(preset));
  }, [open, defaultPlatformKeys]);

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

  useEffect(() => {
    if (!open || selected.size > 0 || !keywordList.length) return;
    const preset = keywordList.slice(0, Math.min(5, keywordList.length));
    setSelected(new Set(preset));
  }, [open, keywordList, selected.size]);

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

  const togglePlatform = (key) => {
    setSelectedPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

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
                  'Searching listings. Firecrawl platforms may take a few minutes.')}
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
              {needsFirecrawlKey && (
                <p className="scrape-modal-error scrape-modal-firecrawl-warn" role="alert">
                  Add a Firecrawl API key in Settings to scrape LinkedIn, Upwork, Indeed, and
                  other Firecrawl platforms.
                </p>
              )}

              <section className="scrape-platform-section">
                <div className="scrape-keyword-actions">
                  <p className="scrape-section-label">Platforms</p>
                  <button type="button" className="btn btn-sm" onClick={selectUsRemoteDefaults}>
                    US remote preset
                  </button>
                  <button type="button" className="btn btn-sm" onClick={selectAllPlatforms}>
                    Select all
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedPlatforms(new Set())}
                  >
                    Clear
                  </button>
                  <span className="scrape-keyword-count">
                    {selectedPlatforms.size} selected
                  </span>
                </div>

                <p className="scrape-section-hint">Job board APIs (no Firecrawl key)</p>
                <div className="scrape-platform-grid">
                  {API_SCRAPE_SOURCES.map((src) => (
                    <label key={src.key} className="scrape-keyword-chip scrape-platform-chip">
                      <input
                        type="checkbox"
                        checked={selectedPlatforms.has(src.key)}
                        onChange={() => togglePlatform(src.key)}
                      />
                      <span>
                        <strong>{src.label}</strong>
                        <small>{src.description}</small>
                      </span>
                    </label>
                  ))}
                </div>

                <p className="scrape-section-hint scrape-section-hint-spaced">
                  US remote via Firecrawl (LinkedIn, Upwork, Indeed, …)
                </p>
                <div className="scrape-platform-grid">
                  {FIRECRAWL_SCRAPE_SOURCES.map((src) => (
                    <label
                      key={src.key}
                      className={`scrape-keyword-chip scrape-platform-chip scrape-platform-firecrawl${
                        selectedPlatforms.has(src.key) ? ' is-on' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedPlatforms.has(src.key)}
                        onChange={() => togglePlatform(src.key)}
                      />
                      <span>
                        <strong>{src.label}</strong>
                        <small>{src.description}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </section>

              <section className="scrape-platform-section scrape-keywords-section">
                <div className="scrape-keyword-actions">
                  <p className="scrape-section-label">Keywords</p>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelected(new Set(keywordList))}
                    disabled={keywordsLoading}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelected(new Set())}
                    disabled={keywordsLoading}
                  >
                    Clear
                  </button>
                  <span className="scrape-keyword-count">{selected.size} selected</span>
                </div>

                {keywordsLoading ? (
                  <div className="scrape-modal-loading">
                    <Spinner size="md" label="Loading keywords…" />
                  </div>
                ) : (
                  <>
                    <div className="scrape-keyword-grid">
                      {keywordList.map((kw) => (
                        <label key={kw} className="scrape-keyword-chip">
                          <input
                            type="checkbox"
                            checked={selected.has(kw)}
                            onChange={() => toggleKeyword(kw)}
                          />
                          <span>{kw}</span>
                        </label>
                      ))}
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
            </>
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
