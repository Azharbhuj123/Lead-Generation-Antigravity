import { useEffect, useMemo, useState } from 'react';
import AiResponseBox from '../AiResponseBox';
import AlertBanner from '../ui/AlertBanner';
import EmptyState from '../ui/EmptyState';
import { LeadsPageSkeleton } from '../ui/PageSkeleton';
import PageHeader from '../ui/PageHeader';
import Spinner from '../ui/Spinner';
import CustomSelect from '../ui/CustomSelect';
import Icon from '../ui/Icon';
import ConfirmDialog from '../leads/ConfirmDialog';
import LeadCard from '../leads/LeadCard';
import LeadDetailModal from '../leads/LeadDetailModal';
import LeadFormModal from '../leads/LeadFormModal';
import LeadsStatsBar from '../leads/LeadsStatsBar';
import { useApp } from '../../context/AppContext';
import {
  EMPTY_LEAD_FORM,
  filterAndSortLeads,
  LEAD_STAGES,
  leadToForm,
} from '../../utils/leadForm';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';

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
    askClaude,
    leadsLoading,
    leadsError,
    scraperRunning,
    scrapeStatus,
    refreshLeads,
    triggerScraper,
  } = useApp();

  const [panelMode, setPanelMode] = useState(null);
  const [viewLead, setViewLead] = useState(null);
  const [editId, setEditId] = useState(null);
  const [createForm, setCreateForm] = useState({ ...EMPTY_LEAD_FORM });
  const [editForm, setEditForm] = useState({ ...EMPTY_LEAD_FORM });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [sort, setSort] = useState('newest');

  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [ai, setAi] = useState({ loading: false, content: '', active: false });
  const [toast, setToast] = useState(null);
  const [scrapeFinishedHandled, setScrapeFinishedHandled] = useState(false);

  const platforms = useMemo(() => {
    const set = new Set(state.leads.map((l) => l.platform || 'Manual'));
    return ['All', ...Array.from(set).sort()];
  }, [state.leads]);

  const leads = useMemo(
    () =>
      filterAndSortLeads(state.leads, {
        search,
        stage: stageFilter,
        platform: platformFilter,
        sort,
      }),
    [state.leads, search, stageFilter, platformFilter, sort]
  );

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
    if (scrapeStatus.new_leads > 0) {
      showToast(
        'success',
        `Added ${scrapeStatus.new_leads} new lead(s) to your pipeline.`,
        'Fetch complete'
      );
    } else if (scrapeStatus.finished_at) {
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
      showToast('success', `"${lead.name}" was removed.`);
    } catch (e) {
      showToast('error', e.message || 'Failed to delete lead.');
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

  const handleScrape = async () => {
    setScrapeFinishedHandled(false);
    try {
      const result = await triggerScraper();
      showToast(
        'info',
        result.message ||
          'Scraper started. This runs RemoteOK & Bark in the background.',
        'Fetching leads'
      );
    } catch (e) {
      showToast('error', e.message || 'Could not start scraper.');
    }
  };

  const aiScoreLeads = async () => {
    const active = state.leads.filter(
      (l) => l.stage !== 'Closed Won' && l.stage !== 'Closed Lost'
    );
    if (!active.length) {
      showToast('warning', 'Add at least one active lead before running AI scoring.');
      return;
    }
    setAi({ loading: true, content: '', active: true });
    const prompt = `You are a B2B health tech sales advisor. Score and prioritise these leads for a health tech founder in Pakistan. For each lead, give a score 1-10 and one specific action to take.

Leads:
${active.map((l) => `- ${l.name} (${l.role}) | Stage: ${l.stage} | Value: $${l.value} | Platform: ${l.platform || 'manual'} | AI score: ${l.ai_score || 0} | Notes: ${l.notes || 'none'}`).join('\n')}

Format: Lead name | Score X/10 | Next action (1 sentence). Then give a 1-sentence overall recommendation.`;

    try {
      const text = await askClaude(prompt);
      setAi({ loading: false, content: text, active: true });
    } catch (e) {
      setAi({
        loading: false,
        content: e.message || 'AI scoring unavailable. Check your API key.',
        active: true,
      });
    }
  };

  const listBusy = leadsLoading || refreshing;

  const renderListContent = () => {
    if (leadsError && !state.leads.length) {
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
      if (state.leads.length === 0) {
        return (
          <EmptyState
            icon="◎"
            title="Your pipeline is empty"
            description="Import leads from job boards or add prospects manually to start tracking deals."
          >
            <button
              type="button"
              className="btn btn-accent"
              onClick={handleScrape}
              disabled={scraperRunning}
            >
              {scraperRunning ? 'Scraping…' : 'Fetch new leads'}
            </button>
            <button type="button" className="btn" onClick={openCreate}>
              Add lead manually
            </button>
          </EmptyState>
        );
      }

      return (
        <EmptyState
          icon="⌕"
          title="No matches"
          description="Try adjusting search or filters to find leads in your pipeline."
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
            onView={() => openView(l)}
            onEdit={() => openEdit(l)}
            onAdvance={() => handleAdvance(l.id)}
            onDelete={() => setDeleteTarget(l)}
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
              disabled={leadsLoading || !state.leads.length}
            >
              <Icon name="sparkles" size={16} />
              AI score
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
        {scraperRunning && (
          <AlertBanner
            type="info"
            title="Fetching leads from job boards"
            message={
              scrapeStatus?.message ||
              'Running backend scraper (RemoteOK & Bark). The list will refresh when done.'
            }
            action={<Spinner size="sm" />}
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
              leads={state.leads}
              filteredCount={leads.length}
              loading={false}
            />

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
                <h2 className="card-title leads-list-title">
                  Pipeline
                  <span className="leads-count-badge">{leads.length}</span>
                </h2>
              </div>

              {renderListContent()}
            </section>
          </>
        )}

        <AiResponseBox
          label="🧠 AI LEAD SCORING"
          content={ai.content}
          loading={ai.loading}
          active={ai.active}
        />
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
          onClose={closePanels}
          onEdit={(lead) => openEdit(lead)}
          onDelete={(lead) => setDeleteTarget(lead)}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete lead?"
        message={
          deleteTarget
            ? `"${deleteTarget.name}" will be removed from the database. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        danger
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
