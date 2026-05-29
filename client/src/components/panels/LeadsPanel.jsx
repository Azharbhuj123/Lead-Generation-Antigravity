import { useEffect, useMemo, useState } from 'react';
import AlertBanner from '../ui/AlertBanner';
import EmptyState from '../ui/EmptyState';
import { LeadsPageSkeleton } from '../ui/PageSkeleton';
import PageHeader from '../ui/PageHeader';
import Spinner from '../ui/Spinner';
import CustomSelect from '../ui/CustomSelect';
import CustomCheckbox from '../ui/CustomCheckbox';
import Icon from '../ui/Icon';
import ConfirmDialog from '../leads/ConfirmDialog';
import LeadCard from '../leads/LeadCard';
import LeadDetailModal from '../leads/LeadDetailModal';
import LeadFormModal from '../leads/LeadFormModal';
import LeadsStatsBar from '../leads/LeadsStatsBar';
import ScrapeLeadsModal from '../leads/ScrapeLeadsModal';
import { useApp } from '../../context/AppContext';
import { fetchScrapeKeywords, scrapeLeadPosting } from '../../services/api';
import { isGoogleMapsLead } from '../../utils/mapsLead';
import {
  deletedPurgeHint,
  REVIEW_APPROVED,
  REVIEW_DELETED,
  REVIEW_PENDING,
  splitLeadsByReview,
} from '../../utils/leadReview';
import {
  EMPTY_LEAD_FORM,
  filterAndSortLeads,
  LEAD_STAGES,
  leadToForm,
} from '../../utils/leadForm';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';
import { isSettingConfigured } from '../../utils/settingsSecrets';

const LEADS_META = TAB_PAGE_META.leads;

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'value-high', label: 'Value (high)' },
  { value: 'value-low', label: 'Value (low)' },
  { value: 'score-high', label: 'AI score (high)' },
  { value: 'name', label: 'Name (A–Z)' },
];

export default function LeadsPanel() {
  const {
    state,
    addLead,
    editLead,
    advanceLead,
    removeLead,
    removeLeads,
    restoreLead,
    runAi,
    leadsLoading,
    leadsError,
    scraperRunning,
    scrapeStatus,
    refreshLeads,
    triggerScraper,
    approveLeads,
    settings,
    integrations,
  } = useApp();

  const hasFirecrawlKey = useMemo(
    () =>
      Boolean(integrations?.firecrawl) ||
      isSettingConfigured(settings, 'firecrawl_api_key'),
    [integrations, settings]
  );

  const [panelMode, setPanelMode] = useState(null);
  const [scrapeModalOpen, setScrapeModalOpen] = useState(false);
  const [scrapeKeywords, setScrapeKeywords] = useState([]);
  const [keywordsLoading, setKeywordsLoading] = useState(false);
  const [activeReviewTab, setActiveReviewTab] = useState(REVIEW_APPROVED);
  const [scrapePendingPreview, setScrapePendingPreview] = useState([]);
  const [viewLead, setViewLead] = useState(null);
  const [editId, setEditId] = useState(null);
  const [createForm, setCreateForm] = useState({ ...EMPTY_LEAD_FORM });
  const [editForm, setEditForm] = useState({ ...EMPTY_LEAD_FORM });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkDeleteIds, setBulkDeleteIds] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [sort, setSort] = useState('newest');

  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [aiScoring, setAiScoring] = useState(false);
  const [toast, setToast] = useState(null);
  const [scrapeFinishedHandled, setScrapeFinishedHandled] = useState(false);
  const [scrapePostingLeadId, setScrapePostingLeadId] = useState(null);

  const { approved, pending, deleted } = useMemo(
    () => splitLeadsByReview(state.leads),
    [state.leads]
  );

  const tabLeads = useMemo(() => {
    if (activeReviewTab === REVIEW_PENDING) return pending;
    if (activeReviewTab === REVIEW_DELETED) return deleted;
    return approved;
  }, [activeReviewTab, approved, pending, deleted]);

  const platforms = useMemo(() => {
    const set = new Set(tabLeads.map((l) => l.platform || 'Manual'));
    return ['All', ...Array.from(set).sort()];
  }, [tabLeads]);

  const leads = useMemo(
    () =>
      filterAndSortLeads(tabLeads, {
        search,
        stage: stageFilter,
        platform: platformFilter,
        sort,
      }),
    [tabLeads, search, stageFilter, platformFilter, sort]
  );

  const pendingForModal = useMemo(() => {
    if (scrapePendingPreview.length) return scrapePendingPreview;
    if (scrapeStatus?.last_run_pending_leads?.length) {
      return scrapeStatus.last_run_pending_leads;
    }
    if (scrapeStatus?.pending_leads?.length) return scrapeStatus.pending_leads;
    return pending;
  }, [scrapePendingPreview, scrapeStatus, pending]);

  const hasActiveFilters =
    search.trim() !== '' ||
    stageFilter !== 'All' ||
    platformFilter !== 'All' ||
    sort !== 'newest';

  const stageOptions = useMemo(
    () => [
      { value: 'All', label: 'All stages' },
      ...LEAD_STAGES.map((s) => ({ value: s, label: s })),
    ],
    []
  );

  const platformOptions = useMemo(
    () =>
      platforms.map((p) => ({
        value: p,
        label: p === 'All' ? 'All platforms' : p,
      })),
    [platforms]
  );

  const sortOptions = useMemo(
    () => SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
    []
  );

  const showToast = (type, message, title) => {
    setToast({ type, message, title });
  };

  useEffect(() => {
    if (!toast || toast.type === 'error') return undefined;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (scraperRunning) {
      setScrapeFinishedHandled(false);
      return;
    }
    if (!scrapeStatus || scrapeFinishedHandled) return;

    setScrapeFinishedHandled(true);
    if (scrapeStatus.last_error) {
      showToast('error', scrapeStatus.last_error, 'Scrape failed');
      return;
    }
    const runLeads =
      scrapeStatus.last_run_pending_leads?.length > 0
        ? scrapeStatus.last_run_pending_leads
        : scrapeStatus.pending_leads || [];

    if (scrapeStatus.new_leads > 0) {
      setScrapePendingPreview(runLeads);
      setActiveReviewTab(REVIEW_PENDING);
      showToast(
        'success',
        `${scrapeStatus.new_leads} lead(s) ready for review in Pending.`,
        'Scrape complete'
      );
    } else if (scrapeStatus.finished_at) {
      setScrapePendingPreview([]);
      showToast(
        'info',
        scrapeStatus.message || 'No new leads found this run.',
        'Fetch complete'
      );
    }
  }, [scraperRunning, scrapeStatus, scrapeFinishedHandled]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshLeads();
      showToast('success', 'Lead list updated from database.');
    } catch (e) {
      showToast('error', e.message || 'Could not refresh leads.');
    } finally {
      setRefreshing(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setStageFilter('All');
    setPlatformFilter('All');
    setSort('newest');
  };

  const openCreate = () => {
    setPanelMode('create');
    setCreateForm({ ...EMPTY_LEAD_FORM });
    setEditId(null);
    setViewLead(null);
  };

  const openView = (lead) => {
    setViewLead(lead);
    setPanelMode('view');
  };

  const openEdit = (lead) => {
    setEditId(lead.id);
    setEditForm(leadToForm(lead));
    setPanelMode('edit');
    setViewLead(null);
  };

  const closePanels = () => {
    setPanelMode(null);
    setViewLead(null);
    setEditId(null);
  };

  const handleCreate = async () => {
    if (!createForm.name.trim()) return;
    setSaving(true);
    try {
      await addLead(createForm);
      setCreateForm({ ...EMPTY_LEAD_FORM });
      setPanelMode(null);
      showToast('success', 'New lead saved to your pipeline.');
    } catch (e) {
      showToast('error', e.message || 'Failed to create lead.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editId || !editForm.name.trim()) return;
    setSaving(true);
    try {
      await editLead(editId, editForm);
      setPanelMode(null);
      setEditId(null);
      showToast('success', 'Lead updated successfully.');
    } catch (e) {
      showToast('error', e.message || 'Failed to update lead.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lead) => {
    setDeleteTarget(null);
    setViewLead(null);
    setPanelMode(null);
    try {
      await removeLead(lead.id);
      showToast(
        'success',
        `"${lead.name}" moved to Deleted. ${deletedPurgeHint({ deleted_at: new Date().toISOString() })}`,
        'Lead deleted'
      );
    } catch (e) {
      showToast('error', e.message || 'Failed to delete lead.');
    }
  };

  const handleRestore = async (lead) => {
    setViewLead(null);
    setPanelMode(null);
    try {
      await restoreLead(lead.id);
      showToast(
        'success',
        `"${lead.name}" is back in your approved pipeline.`,
        'Lead restored'
      );
      if (activeReviewTab === REVIEW_DELETED) {
        setActiveReviewTab(REVIEW_APPROVED);
      }
    } catch (e) {
      showToast('error', e.message || 'Failed to restore lead.');
    }
  };

  const handleApproveOne = async (id) => {
    try {
      await approveLeads([id]);
      setScrapePendingPreview((prev) => prev.filter((l) => l.id !== id));
      showToast('success', 'Lead approved and added to your pipeline.');
    } catch (e) {
      showToast('error', e.message || 'Failed to approve lead.');
    }
  };

  const handleApproveMany = async (ids) => {
    const unique = [...new Set(ids)].filter(Boolean);
    if (!unique.length) return;
    await approveLeads(unique);
    setScrapePendingPreview((prev) => prev.filter((l) => !unique.includes(l.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      unique.forEach((id) => next.delete(id));
      return next;
    });
  };

  const handleRejectMany = async (ids) => {
    const unique = [...new Set(ids)].filter(Boolean);
    if (!unique.length) return;
    await removeLeads(unique);
    setScrapePendingPreview((prev) => prev.filter((l) => !unique.includes(l.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      unique.forEach((id) => next.delete(id));
      return next;
    });
  };

  const handleRestoreMany = async (ids) => {
    const unique = [...new Set(ids)].filter(Boolean);
    if (!unique.length) return;
    await Promise.all(unique.map((id) => restoreLead(id)));
    setSelectedIds(new Set());
    if (activeReviewTab === REVIEW_DELETED) {
      setActiveReviewTab(REVIEW_APPROVED);
    }
  };

  useEffect(() => {
    setSelectedIds(new Set());
  }, [activeReviewTab]);

  const toggleLeadSelected = (id, checked) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(leads.map((l) => l.id)));
  };

  const clearSelection = () => setSelectedIds(new Set());

  const selectedCount = selectedIds.size;
  const allVisibleSelected =
    leads.length > 0 && leads.every((l) => selectedIds.has(l.id));
  const someVisibleSelected = leads.some((l) => selectedIds.has(l.id));

  const runBulkAction = async (fn, successMsg) => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      await fn(ids);
      showToast('success', successMsg.replace('{n}', String(ids.length)));
    } catch (e) {
      showToast('error', e.message || 'Bulk action failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const openScrapeModal = async () => {
    setScrapeModalOpen(true);
    setKeywordsLoading(true);
    try {
      const kws = await fetchScrapeKeywords();
      setScrapeKeywords(kws);
    } catch (e) {
      showToast('error', e.message || 'Could not load keywords.');
      setScrapeModalOpen(false);
    } finally {
      setKeywordsLoading(false);
    }
  };

  const handleAdvance = async (id) => {
    try {
      await advanceLead(id);
      showToast('success', 'Stage advanced.');
    } catch (e) {
      showToast('error', e.message || 'Failed to update stage.');
    }
  };

  const handleScrape = () => {
    setScrapeFinishedHandled(false);
    setScrapePendingPreview([]);
    openScrapeModal();
  };

  const handleScrapePosting = async (lead) => {
    if (!lead?.id || !lead?.url) {
      showToast('warning', 'This lead needs a job posting URL before it can be scraped.');
      return;
    }
    if (!hasFirecrawlKey) {
      showToast('error', 'Add your Firecrawl API key in Settings → Scraper.');
      return;
    }
    if (isGoogleMapsLead(lead)) {
      showToast('warning', 'Scrape posting is for job boards, not Google Maps businesses.');
      return;
    }

    setScrapePostingLeadId(lead.id);
    try {
      const updated = await scrapeLeadPosting(lead.id);
      setViewLead((current) => (current?.id === updated.id ? updated : current));
      setScrapePendingPreview((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l))
      );
      await refreshLeads();
      showToast(
        'success',
        'Job page scraped — pay, duration, skills, and contact fields were updated.',
        'Posting enriched'
      );
    } catch (e) {
      showToast('error', e.message || 'Could not scrape this posting.');
    } finally {
      setScrapePostingLeadId(null);
    }
  };

  const handleStartScrape = async ({ keywords, platforms, location, scrapeMode }) => {
    setScrapeFinishedHandled(false);
    try {
      return await triggerScraper({ keywords, platforms, location, scrapeMode });
    } catch (e) {
      showToast('error', e.message || 'Could not start scraper.');
      throw e;
    }
  };

  const aiScoreLeads = async () => {
    const active = approved.filter(
      (l) => l.stage !== 'Closed Won' && l.stage !== 'Closed Lost'
    );
    if (!active.length) {
      showToast('warning', 'Add at least one active lead before running AI scoring.');
      return;
    }
    setAiScoring(true);
    try {
      await runAi('lead_scoring');
    } catch {
      /* error shown in AI response modal */
    } finally {
      setAiScoring(false);
    }
  };

  const listBusy = leadsLoading || refreshing;

  const renderListContent = () => {
    if (leadsError && !tabLeads.length && !state.leads.length) {
      return (
        <EmptyState
          icon="!"
          title="Could not load leads"
          description={leadsError}
        >
          <button type="button" className="btn btn-accent" onClick={handleRefresh}>
            Try again
          </button>
        </EmptyState>
      );
    }

    if (!leads.length) {
      if (tabLeads.length === 0) {
        const emptyCopy = {
          [REVIEW_APPROVED]: {
            title: 'No approved leads yet',
            description:
              'Fetch leads from job boards (they start as Pending), approve them, or add prospects manually.',
          },
          [REVIEW_PENDING]: {
            title: 'No pending leads',
            description:
              'Run a scrape to import new leads here for review before they join your pipeline.',
          },
          [REVIEW_DELETED]: {
            title: 'No deleted leads',
            description:
              'Deleted leads appear here for 24 hours. Use Restore to return them to your approved pipeline.',
          },
        }[activeReviewTab];
        return (
          <EmptyState
            icon="◎"
            title={emptyCopy.title}
            description={emptyCopy.description}
          >
            {activeReviewTab === REVIEW_APPROVED && (
              <>
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={handleScrape}
                  disabled={scraperRunning}
                >
                  Fetch leads
                </button>
                <button type="button" className="btn" onClick={openCreate}>
                  Add lead manually
                </button>
              </>
            )}
            {activeReviewTab === REVIEW_PENDING && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={handleScrape}
                disabled={scraperRunning}
              >
                Fetch leads
              </button>
            )}
          </EmptyState>
        );
      }

      return (
        <EmptyState
          icon="⌕"
          title="No matches"
          description="Try adjusting search or filters in this tab."
        >
          <button type="button" className="btn btn-accent" onClick={clearFilters}>
            Clear filters
          </button>
        </EmptyState>
      );
    }

    return (
      <div className={`lead-card-list ${refreshing ? 'is-refreshing' : ''}`}>
        {refreshing && (
          <div className="lead-list-overlay" aria-hidden="true">
            <Spinner size="sm" label="Refreshing…" />
          </div>
        )}
        {leads.map((l) => (
          <LeadCard
            key={l.id}
            lead={l}
            reviewMode={activeReviewTab}
            selectable
            selected={selectedIds.has(l.id)}
            onSelectChange={(checked) => toggleLeadSelected(l.id, checked)}
            deletedHint={
              activeReviewTab === REVIEW_DELETED
                ? deletedPurgeHint(l)
                : undefined
            }
            onView={() => openView(l)}
            onEdit={() => openEdit(l)}
            onAdvance={() => handleAdvance(l.id)}
            onApprove={
              activeReviewTab === REVIEW_PENDING
                ? () => handleApproveOne(l.id)
                : undefined
            }
            onDelete={() => setDeleteTarget(l)}
            onRestore={
              activeReviewTab === REVIEW_DELETED
                ? () => handleRestore(l)
                : undefined
            }
          />
        ))}
      </div>
    );
  };

  return (
    <div className="leads-page">
      <PageHeader
        className="leads-page-header"
        title={TAB_PAGE_TITLES.leads}
        subtitle={LEADS_META.subtitle}
        icon={LEADS_META.icon}
        eyebrow={LEADS_META.eyebrow}
        actions={
          <>
            <button
              type="button"
              className="btn btn-with-icon"
              onClick={handleRefresh}
              disabled={listBusy}
            >
              {refreshing ? (
                <span className="btn-spinner" aria-hidden="true" />
              ) : (
                <Icon name="refresh" size={16} />
              )}
              {refreshing ? 'Refreshing' : 'Refresh'}
            </button>
            <button
              type="button"
              className="btn btn-ai btn-with-icon"
              onClick={handleScrape}
              disabled={scraperRunning || leadsLoading}
            >
              {scraperRunning ? (
                <span className="btn-spinner" aria-hidden="true" />
              ) : (
                <Icon name="globe" size={16} />
              )}
              {scraperRunning ? 'Scraping…' : 'Fetch leads'}
            </button>
            <button
              type="button"
              className="btn btn-ai btn-with-icon"
              onClick={aiScoreLeads}
              disabled={leadsLoading || !approved.length || aiScoring}
            >
              {aiScoring ? (
                <span className="btn-spinner" aria-hidden="true" />
              ) : (
                <Icon name="sparkles" size={16} />
              )}
              {aiScoring ? 'Scoring…' : 'AI score'}
            </button>
            <button
              type="button"
              className="btn btn-accent btn-with-icon"
              onClick={openCreate}
            >
              <Icon name="plus" size={16} />
              Add lead
            </button>
          </>
        }
      />

      <div className="content leads-page-content">
        {pending.length > 0 && activeReviewTab !== REVIEW_PENDING && (
          <AlertBanner
            type="warning"
            className="leads-pending-banner"
            title={`${pending.length} lead(s) awaiting approval`}
            message="Review pending leads before they appear in your approved pipeline."
            action={
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setActiveReviewTab(REVIEW_PENDING)}
              >
                Review pending
              </button>
            }
          />
        )}

        {leadsError && state.leads.length > 0 && (
          <AlertBanner
            type="warning"
            title="Connection issue"
            message={`Showing cached leads. ${leadsError}`}
            action={
              <button type="button" className="btn btn-sm" onClick={handleRefresh}>
                Retry
              </button>
            }
          />
        )}

        {toast && (
          <AlertBanner
            type={toast.type}
            title={toast.title}
            message={toast.message}
            onDismiss={() => setToast(null)}
            autoDismissMs={toast.type === 'error' ? 0 : 4500}
          />
        )}

        {leadsLoading ? (
          <LeadsPageSkeleton />
        ) : (
          <>
            <LeadsStatsBar
              leads={approved}
              filteredCount={leads.length}
              loading={false}
            />

            <div className="leads-review-tabs" role="tablist" aria-label="Lead review status">
              <button
                type="button"
                role="tab"
                aria-selected={activeReviewTab === REVIEW_APPROVED}
                className={`leads-review-tab ${activeReviewTab === REVIEW_APPROVED ? 'is-active' : ''}`}
                onClick={() => setActiveReviewTab(REVIEW_APPROVED)}
              >
                Approved
                <span className="leads-review-tab-badge">{approved.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeReviewTab === REVIEW_PENDING}
                className={`leads-review-tab leads-review-tab--pending ${activeReviewTab === REVIEW_PENDING ? 'is-active' : ''}`}
                onClick={() => setActiveReviewTab(REVIEW_PENDING)}
              >
                Pending
                <span className="leads-review-tab-badge">{pending.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeReviewTab === REVIEW_DELETED}
                className={`leads-review-tab leads-review-tab--deleted ${activeReviewTab === REVIEW_DELETED ? 'is-active' : ''}`}
                onClick={() => setActiveReviewTab(REVIEW_DELETED)}
              >
                Deleted
                <span className="leads-review-tab-badge">{deleted.length}</span>
              </button>
            </div>

            <section className="card leads-list-card">
              <div className="leads-toolbar">
                <div className="leads-search-wrap">
                  <Icon name="search" size={16} className="leads-search-icon" />
                  <input
                    className="input leads-search"
                    placeholder="Search name, notes, platform…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Search leads"
                  />
                </div>
                <CustomSelect
                  className="leads-filter-select"
                  size="sm"
                  value={stageFilter}
                  onChange={setStageFilter}
                  options={stageOptions}
                />
                <CustomSelect
                  className="leads-filter-select"
                  size="sm"
                  value={platformFilter}
                  onChange={setPlatformFilter}
                  options={platformOptions}
                />
                <CustomSelect
                  className="leads-filter-select"
                  size="sm"
                  value={sort}
                  onChange={setSort}
                  options={sortOptions}
                />
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="btn btn-sm leads-clear-filters"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="leads-list-header">
                <div className="leads-list-header-main">
                  {leads.length > 0 && (
                    <CustomCheckbox
                      className="leads-select-all"
                      checked={allVisibleSelected}
                      indeterminate={someVisibleSelected && !allVisibleSelected}
                      onChange={(checked) =>
                        checked ? selectAllVisible() : clearSelection()
                      }
                      aria-label="Select all visible leads"
                    >
                      Select
                    </CustomCheckbox>
                  )}
                  <h2 className="card-title leads-list-title">
                    {activeReviewTab === REVIEW_APPROVED && 'Approved pipeline'}
                    {activeReviewTab === REVIEW_PENDING && 'Pending review'}
                    {activeReviewTab === REVIEW_DELETED && 'Deleted'}
                    <span className="leads-count-badge">{leads.length}</span>
                  </h2>
                </div>
                {activeReviewTab === REVIEW_PENDING && pending.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={bulkBusy}
                    onClick={() =>
                      runBulkAction(
                        () => handleApproveMany(pending.map((l) => l.id)),
                        '{n} lead(s) approved'
                      )
                    }
                  >
                    Approve all in tab
                  </button>
                )}
              </div>

              {selectedCount > 0 && (
                <div className="leads-bulk-bar" role="status" aria-live="polite">
                  <span className="leads-bulk-count">
                    <strong>{selectedCount}</strong> selected
                  </span>
                  <div className="leads-bulk-actions">
                    {activeReviewTab === REVIEW_PENDING && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm btn-accent"
                          disabled={bulkBusy}
                          onClick={() =>
                            runBulkAction(
                              (ids) => handleApproveMany(ids),
                              '{n} lead(s) approved'
                            )
                          }
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          disabled={bulkBusy}
                          onClick={() => setBulkDeleteIds([...selectedIds])}
                        >
                          Delete
                        </button>
                      </>
                    )}
                    {activeReviewTab === REVIEW_APPROVED && (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        disabled={bulkBusy}
                        onClick={() => setBulkDeleteIds([...selectedIds])}
                      >
                        Delete
                      </button>
                    )}
                    {activeReviewTab === REVIEW_DELETED && (
                      <button
                        type="button"
                        className="btn btn-sm btn-accent"
                        disabled={bulkBusy}
                        onClick={() =>
                          runBulkAction(
                            (ids) => handleRestoreMany(ids),
                            '{n} lead(s) restored'
                          )
                        }
                      >
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={bulkBusy}
                      onClick={clearSelection}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {renderListContent()}
            </section>
          </>
        )}

      </div>

      <LeadFormModal
        open={panelMode === 'create'}
        title="Create lead"
        subtitle="Add a manual prospect to your pipeline"
        form={createForm}
        onChange={setCreateForm}
        onSubmit={handleCreate}
        onClose={closePanels}
        submitLabel="Create lead"
        saving={saving}
      />

      <LeadFormModal
        open={panelMode === 'edit'}
        title="Edit lead"
        subtitle={editForm.name ? `Updating ${editForm.name}` : 'Update lead details'}
        form={editForm}
        onChange={setEditForm}
        onSubmit={handleUpdate}
        onClose={closePanels}
        submitLabel="Save changes"
        saving={saving}
      />

      {panelMode === 'view' && viewLead && (
        <LeadDetailModal
          lead={viewLead}
          reviewStatus={viewLead.review_status}
          deletedHint={
            viewLead.review_status === REVIEW_DELETED
              ? deletedPurgeHint(viewLead)
              : undefined
          }
          onClose={closePanels}
          onEdit={(lead) => openEdit(lead)}
          onDelete={(lead) => setDeleteTarget(lead)}
          onRestore={
            viewLead.review_status === REVIEW_DELETED
              ? (lead) => handleRestore(lead)
              : undefined
          }
          canScrapePosting={
            hasFirecrawlKey &&
            Boolean(viewLead.url) &&
            !isGoogleMapsLead(viewLead) &&
            viewLead.review_status !== REVIEW_DELETED
          }
          scrapePostingBusy={scrapePostingLeadId === viewLead.id}
          onScrapePosting={handleScrapePosting}
        />
      )}

      <ScrapeLeadsModal
        open={scrapeModalOpen}
        onClose={() => {
          if (!scraperRunning) setScrapeModalOpen(false);
        }}
        keywordOptions={scrapeKeywords}
        keywordsLoading={keywordsLoading}
        scraperRunning={scraperRunning}
        scrapeStatus={scrapeStatus}
        pendingLeads={pendingForModal}
        hasFirecrawlKey={hasFirecrawlKey}
        onStartScrape={handleStartScrape}
        onApprove={handleApproveMany}
        onReject={handleRejectMany}
        onApproveAll={() => handleApproveMany(pendingForModal.map((l) => l.id))}
        hasFirecrawlKey={hasFirecrawlKey}
        onScrapePosting={handleScrapePosting}
        scrapePostingLeadId={scrapePostingLeadId}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete lead?"
        message={
          deleteTarget
            ? `"${deleteTarget.name}" will move to Deleted and be permanently removed after 24 hours.`
            : ''
        }
        confirmLabel="Delete"
        danger
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(bulkDeleteIds?.length)}
        title={`Delete ${bulkDeleteIds?.length || 0} lead(s)?`}
        message="Selected leads will move to Deleted and be permanently removed after 24 hours."
        confirmLabel={`Delete ${bulkDeleteIds?.length || 0}`}
        danger
        onConfirm={async () => {
          const ids = bulkDeleteIds || [];
          setBulkDeleteIds(null);
          setBulkBusy(true);
          try {
            await handleRejectMany(ids);
            showToast('success', `${ids.length} lead(s) moved to Deleted.`);
          } catch (e) {
            showToast('error', e.message || 'Failed to delete leads.');
          } finally {
            setBulkBusy(false);
          }
        }}
        onCancel={() => setBulkDeleteIds(null)}
      />
    </div>
  );
}
